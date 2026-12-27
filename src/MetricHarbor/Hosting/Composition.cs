using System.Reflection;
using ModelContextProtocol.AspNetCore;
using MetricHarbor.Logic;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Transport;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.Extensions.Options;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;
using MetricHarbor.Persistence;

namespace MetricHarbor;

/// <summary>
/// Builds the server and runs deployment commands with the same validated settings.
/// </summary>
internal static class Composition
{
    /// <summary>
    /// Starts the portal or executes the migration command.
    /// </summary>
    /// <param name="args">
    /// Command line switches.
    /// </param>
    /// <returns>
    /// The command lifetime.
    /// </returns>
    internal static async Task RunAsync(string[] args)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            Args = args,
            WebRootPath = Path.Combine(AppContext.BaseDirectory, "wwwroot")
        });
        builder.Host.UseDefaultServiceProvider(o => { o.ValidateScopes = true; o.ValidateOnBuild = true; });
        var services = builder.Services;
        services.AddOptions<DatabaseOptions>().BindConfiguration("Database")
            .Validate(x => !string.IsNullOrWhiteSpace(x.Connection), "Set Database__Connection.").ValidateOnStart();
        services.AddSingleton<IDatabase, Database>();
        services.AddScoped<ISql,Session>();
        services.AddScoped<IWork>(provider=>(IWork)provider.GetRequiredService<ISql>());
        services.AddScoped<IRegistry,Registry>();
        services.AddScoped<IAccess,Access>();
        services.AddScoped<IDirectoryService,DirectoryService>();
        services.AddSingleton<IBootstrap,Bootstrap>();
        var dev=builder.Environment.IsDevelopment();
        const string IDENTITY="Identity";
        var config=builder.Configuration.GetSection(IDENTITY).Get<IdentityOptions>()??new IdentityOptions();
        services.AddOptions<IdentityOptions>().BindConfiguration(IDENTITY)
            .Validate(x=>!string.IsNullOrWhiteSpace(x.Owner) && ValidOrigin(x.Issuer,dev) && ValidOrigin(x.Origin,dev),
                "Set Identity issuer, owner and origin. HTTPS is required in production.").ValidateOnStart();
        services.AddOpenApi();
        services.AddMemoryCache();
        services.AddSingleton<ITicketStore,Tickets>();
        services.AddAntiforgery(o=>o.HeaderName="X-CSRF");
        services.ConfigureHttpJsonOptions(o=>Wire.Configure(o.SerializerOptions));
        services.Configure<RouteHandlerOptions>(o=>o.ThrowOnBadRequest=true);
        builder.WebHost.ConfigureKestrel(o=>o.Limits.MaxRequestBodySize=2_097_152);
        services.AddOptions<CookieAuthenticationOptions>("session").Configure<ITicketStore>((o,store)=>o.SessionStore=store);
        var auth=services.AddAuthentication("session")
            .AddCookie("session",o=>{
                o.Cookie.SecurePolicy=dev?CookieSecurePolicy.SameAsRequest:CookieSecurePolicy.Always;
                o.Cookie.HttpOnly=true;
                o.Events.OnRedirectToLogin=c=>{c.Response.StatusCode=401;return Task.CompletedTask;};
            })
            .AddOpenIdConnect("oidc",o=>{
                o.Authority=config.Issuer;
                o.ClientId=config.ClientId;
                o.ClientSecret=config.Secret;
                o.ResponseType="code";
                o.ResponseMode="query";
                o.UsePkce=true;
                o.RequireHttpsMetadata=!dev;
                o.MapInboundClaims=false;
                o.SignInScheme="session";
                o.Events.OnTokenValidated=ctx=>{
                    var identity=(System.Security.Claims.ClaimsIdentity)ctx.Principal!.Identity!;
                    if(!identity.HasClaim(c=>c.Type=="iss"))identity.AddClaim(new("iss",ctx.SecurityToken.Issuer));
                    return Task.CompletedTask;
                };
                o.ClaimActions.Clear();
                o.TokenValidationParameters.ValidIssuer=config.Issuer;
                if(dev){
                    o.NonceCookie.SameSite=o.CorrelationCookie.SameSite=SameSiteMode.Lax;
                    o.NonceCookie.SecurePolicy=o.CorrelationCookie.SecurePolicy=CookieSecurePolicy.SameAsRequest;
                }
            });
        foreach(var resource in new[]{"api","mcp/client","mcp/admin"})
            auth.AddJwtBearer(resource,o=>{
                o.Authority=config.Issuer;
                o.Audience=config.Origin+"/"+resource;
                o.RequireHttpsMetadata=!dev;
                o.MapInboundClaims=false;
                o.TokenValidationParameters.ValidIssuer=config.Issuer;
                o.TokenValidationParameters.ClockSkew=TimeSpan.Zero;
            });
        services.AddSingleton<IClock,Clock>();
        services.AddScoped<IDataStore,DataStore>();
        services.AddScoped<IDataService,DataService>();
        services.AddScoped<ICatalog,Catalog>();
        services.AddScoped<IMetrics,Metrics>();
        services.AddScoped<IBoardStore,BoardStore>();
        services.AddScoped<IBoards,Boards>();
        services.AddScoped<IGrantStore,GrantStore>();
        services.AddScoped<IIntegrations,Integrations>();
        services.AddHttpContextAccessor();
        services.AddMcpServer().WithHttpTransport(o=>o.SessionMode=HttpServerSessionMode.Stateless)
            .WithListToolsHandler((r,ct)=>ValueTask.FromResult(Tools.List(r.Services!.GetRequiredService<IHttpContextAccessor>().HttpContext!)))
            .WithCallToolHandler(async(r,ct)=>{
                var scope=r.Services!;
                return await Tools.CallAsync(scope.GetRequiredService<IHttpContextAccessor>().HttpContext!,r.Params!,
                    scope.GetRequiredService<IDataService>(),scope.GetRequiredService<IMetrics>(),scope.GetRequiredService<IBoards>(),ct);
            });
        await using var app = builder.Build();
        if (args.Contains("migrate"))
        {
            await app.Services.GetRequiredService<IDatabase>().MigrateAsync(app.Lifetime.ApplicationStopping);
            return;
        }
        app.UseDefaultFiles();
        app.UseStaticFiles();
        app.MapGet("/health/live", () => Results.Ok());
        app.MapGet("/health/ready", async (CancellationToken token) =>
            await app.Services.GetRequiredService<IDatabase>().ReadyAsync(token) ? Results.Ok() : Results.StatusCode(StatusCodes.Status503ServiceUnavailable));
        app.MapGet("/version", () => new { tag = "v" + typeof(Composition).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()!.InformationalVersion });
        app.Use(HttpApi.ErrorsAsync);
        app.UseAuthentication();
        app.MapGet("/login",()=>Results.Challenge(new AuthenticationProperties{RedirectUri="/"},["oidc"]));
        app.Use(async (context,next)=>{
            var request=context.Request;
            var mcp=request.Path.StartsWithSegments("/mcp");
            if(mcp || request.Path.StartsWithSegments("/api")){
                var bearer=mcp || request.Headers.ContainsKey("Authorization");
                if(bearer){
                    var resource=mcp?(request.Path.StartsWithSegments("/mcp/admin")?"mcp/admin":"mcp/client"):"api";
                    var result=await context.AuthenticateAsync(resource);
                    if(!result.Succeeded){
                        context.Response.Headers.WWWAuthenticate=$"Bearer resource_metadata=\"{config.Origin}/.well-known/oauth-protected-resource/{resource}\"";
                        throw new Rejection("unauthorized");
                    }
                    context.User=result.Principal!;
                }
                if(context.User.Identity?.IsAuthenticated!=true)throw new Rejection("unauthorized");
                if(!bearer&&!HttpMethods.IsGet(request.Method))await app.Services.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
                context.Response.Headers.CacheControl="no-store";
            }
            await next();
        });
        app.MapOpenApi();
        var api=app.MapGroup("/api/v1");
        HttpApi.Projects(api);
        static bool ValidOrigin(string origin,bool local)=>Uri.TryCreate(origin,UriKind.Absolute,out var uri) &&
            (uri.Scheme==Uri.UriSchemeHttps || local && uri.IsLoopback && uri.Scheme==Uri.UriSchemeHttp);
        DataRoutes.Map(api);
        MetricRoutes.Map(api);
        BoardRoutes.Map(api);
        GrantRoutes.Map(api);
        foreach(var resource in new[]{"mcp/client","mcp/admin"}){
            app.MapMcp("/"+resource);
            app.MapGet("/.well-known/oauth-protected-resource/"+resource,()=>new{resource=config.Origin+"/"+resource,authorization_servers=new[]{config.Issuer}});
        }
        await app.RunAsync();
    }
}


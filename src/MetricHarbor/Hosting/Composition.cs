using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Logic;
using MetricHarbor.Models;
using MetricHarbor.Persistence;
using MetricHarbor.Transport;

using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.Options;

using ModelContextProtocol.AspNetCore;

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
        const string BRANDING_SECTION = "Branding";
        services.AddOptions<BrandingOptions>().BindConfiguration(BRANDING_SECTION)
            .PostConfigure(x => x.CompanyName = x.CompanyName?.Trim() ?? string.Empty)
            .Validate(x => !x.CompanyName.Any(char.IsControl), "CompanyName must be a single line.")
            .ValidateOnStart();
        const string DATABASE_SECTION = "Database";
        services.AddOptions<DatabaseOptions>().BindConfiguration(DATABASE_SECTION)
            .Validate(Database.IsConfigured,
                "Check Database__Connection and Database__MigrationTimeoutSeconds (1 to 86400).")
            .ValidateOnStart();
        services.AddSingleton<IDatabase, Database>();
        services.AddScoped<ISql, Session>();
        services.AddScoped<IWork>(provider => (IWork)provider.GetRequiredService<ISql>());
        services.AddScoped<ISourceSwitcher, SourceSwitcher>();
        const string NOTIFICATIONS = "Notifications";
        services.AddOptions<AlertOptions>().BindConfiguration(NOTIFICATIONS)
            .Validate(x => x.Valid(), "Check approved alert routes and SMTP settings.").ValidateOnStart();
        services.AddHttpClient<IAlertDelivery, AlertDelivery>()
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
            {
                AllowAutoRedirect = false,
                UseCookies = false
            }).RemoveAllLoggers();
        services.AddScoped<IAlertSubscriptions, AlertSubscriptions>();
        services.AddScoped<INotifications, Notifications>();
        services.AddScoped<IMarkerStore, MarkerStore>();
        services.AddScoped<IReviews, Reviews>();
        services.AddScoped<IReviewGuard, Reviews>();
        services.AddScoped<IReviewStore, ReviewStore>();
        services.AddScoped<IAlerts, Alerts>();
        services.AddScoped<IAlertStore, AlertStore>();
        services.AddScoped<IQualityStore, QualityStore>();
        services.AddScoped<IQuality, Quality>();
        services.AddScoped<IProposalStore, ProposalStore>();
        services.AddScoped<IProposals, Proposals>();
        services.AddScoped<IDraftPreview, Boards>();
        services.AddScoped<IWorkspaceStore, WorkspaceStore>();
        services.AddScoped<IWorkspace, Workspace>();
        services.AddScoped<IRegistry, Registry>();
        services.AddScoped<IAccess, Access>();
        services.AddScoped<IDirectoryService, DirectoryService>();
        services.AddSingleton<IBootstrap, Bootstrap>();
        var dev = builder.Environment.IsDevelopment();
        const string IDENTITY = "Identity";
        var config = builder.Configuration.GetSection(IDENTITY).Get<IdentityOptions>() ??
            new IdentityOptions();
        services.AddOptions<IdentityOptions>().BindConfiguration(IDENTITY)
            .Validate(x => !string.IsNullOrWhiteSpace(x.Owner) && !string.IsNullOrWhiteSpace(x.ClientId) &&
                ValidOrigin(x.Issuer, dev || x.Demo) && ValidOrigin(x.Origin, dev || x.Demo) &&
                new Uri(x.Origin).GetLeftPart(UriPartial.Authority) == x.Origin,
                "Set Identity issuer, owner and origin. HTTPS is required in production.").ValidateOnStart();
        services.AddOpenApi(options => options
            .AddDocumentTransformer((document, _, _) =>
            {
                ApiContract.Describe(document);
                return Task.CompletedTask;
            })
            .AddSchemaTransformer((schema, context, _) =>
        {
            var type = context.JsonTypeInfo.Type;
            if (type.Namespace == typeof(ProjectId).Namespace)
            {
                var scalar = Microsoft.OpenApi.JsonSchemaType.String;
                if (context.JsonPropertyInfo?.IsGetNullable == true ||
                    schema.Type?.HasFlag(Microsoft.OpenApi.JsonSchemaType.Null) == true)
                    scalar |= Microsoft.OpenApi.JsonSchemaType.Null;
                if (type.Name.EndsWith("Id", StringComparison.Ordinal))
                {
                    schema.Type = scalar;
                    schema.Format = "uuid";
                }
                else if (type == typeof(MetricKey) || type == typeof(FieldKey) ||
                    type == typeof(DatasetKey) || type == typeof(ProjectSlug))
                    schema.Type = scalar;
            }
            return Task.CompletedTask;
        }));
        services.AddMemoryCache();
        services.AddSingleton<ITicketStore, Tickets>();
        services.AddAntiforgery(o => o.HeaderName = "X-CSRF");
        services.ConfigureHttpJsonOptions(o => Wire.Configure(o.SerializerOptions));
        services.Configure<RouteHandlerOptions>(o => o.ThrowOnBadRequest = true);
        const int MAX_BODY_BYTES = 2_097_152;
        builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = MAX_BODY_BYTES);
        if (!config.Demo)
            ConfigureAuthentication(services, config, dev);
        if (!config.Demo)
        {
            Monitor<IReviews>(services, (reviews, token) => reviews.ScanAsync(token));
            Monitor<IQuality>(services, (quality, token) => quality.ScanAsync(token));
            Monitor<IAlerts>(services, (alerts, token) => alerts.ScanAsync(token));
            Monitor<INotifications>(services, (delivery, token) => delivery.DispatchAsync(token));
        }
        services.AddSingleton<IClock, Clock>();
        services.AddScoped<IDataStore, DataStore>();
        services.AddScoped<IDataService, DataService>();
        services.AddSingleton<ISeriesCache, SeriesCache>();
        services.AddScoped<ICatalog, Catalog>();
        services.AddScoped<IMetrics, Metrics>();
        services.AddScoped<IViewStore, ViewStore>();
        services.AddScoped<ILiveViews, LiveViews>();
        services.AddScoped<IReportStore, ReportStore>();
        services.AddScoped<IDecisionStore, DecisionStore>();
        services.AddScoped<IDecisions, Decisions>();
        services.AddScoped<IReportCapture, Reports>();
        services.AddScoped<IReports, Reports>();
        services.AddScoped<IBoardStore, BoardStore>();
        services.AddScoped<IBoards, Boards>();
        services.AddScoped<IGrantStore, GrantStore>();
        services.AddScoped<IIntegrations, Integrations>();
        services.AddHttpContextAccessor();
        services.AddMcpServer().WithHttpTransport(o => o.SessionMode = HttpServerSessionMode.Stateless)
            .WithListToolsHandler((r, ct) => ValueTask.FromResult(Tools.List(
                r.Services!.GetRequiredService<IHttpContextAccessor>().HttpContext!)))
            .WithCallToolHandler(async (r, ct) =>
            {
                var scope = r.Services!;
                return await Tools.CallAsync(scope.GetRequiredService<IHttpContextAccessor>().HttpContext!,
                    r.Params!,
                    scope.GetRequiredService<IDataService>(), scope.GetRequiredService<IMetrics>(),
                    scope.GetRequiredService<IBoards>(), scope.GetRequiredService<IProposals>(), ct);
            });
        await using var app = builder.Build();
        if (args.Contains("migrate"))
        {
            await app.Services.GetRequiredService<IDatabase>().MigrateAsync(app.Lifetime.ApplicationStopping);
            return;
        }
        app.Use((HttpContext context, RequestDelegate next) =>
        {
            var path = context.Request.Path;
            if (path == "/" || path == "/index.html" ||
                (context.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText == WORKSPACE_PATH)
            {
                var started = Stopwatch.GetTimestamp();
                context.Response.OnStarting(() =>
                {
                    if (context.Response.StatusCode is StatusCodes.Status200OK or
                        StatusCodes.Status304NotModified)
                    {
                        var ms = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
                        context.Response.Headers["Server-Timing"] = FormattableString.Invariant(
                            $"app;dur={ms:F1}");
                    }
                    return Task.CompletedTask;
                });
            }
            return next(context);
        });
        app.UseDefaultFiles();
        var assets = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var path in new[]
        {
            "/app.css", "/app.js", "/ui.js", "/workspace.js", "/chart-engine.js", "/designer-grid.js"
        })
        {
            var asset = app.Environment.WebRootFileProvider.GetFileInfo(path);
            if (!asset.Exists)
                continue;
            using var stream = asset.CreateReadStream();
            assets.Add(path, Convert.ToHexStringLower(SHA256.HashData(stream)));
        }
        var staticFiles = new StaticFileOptions
        {
            OnPrepareResponse = file =>
            {
                var request = file.Context.Request;
                if (request.Path.Value is { } path && assets.TryGetValue(path, out var digest) &&
                    request.Query["v"].ToString() == digest)
                    file.Context.Response.Headers.CacheControl = "public,max-age=31536000,immutable";
                else
                    file.Context.Response.Headers.CacheControl = "no-cache";
            }
        };
        app.UseStaticFiles(staticFiles);
        app.MapFallbackToFile(WORKSPACE_PATH, "index.html", staticFiles);
        app.MapGet("/health/live", () => Results.Ok());
        app.MapGet("/health/ready", async (CancellationToken token) =>
            await app.Services.GetRequiredService<IDatabase>().ReadyAsync(token) ? Results.Ok() :
                Results.StatusCode(StatusCodes.Status503ServiceUnavailable));
        var assembly = typeof(Composition).Assembly;
        var version = assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>();
        var tag = "v" + version!.InformationalVersion;
        app.MapGet("/version", (IOptions<BrandingOptions> branding) =>
            new
            {
                tag,
                branding.Value.CompanyName
            });
        var logger = app.Services.GetRequiredService<ILogger<Program>>();
        ArgumentNullException.ThrowIfNull(logger);
        app.Use((HttpContext context, RequestDelegate next) => HttpApi.ErrorsAsync(context, next, logger));
        if (config.Demo)
        {
            app.Use(async (context, next) =>
            {
                var path = context.Request.Path;
                if (path.StartsWithSegments("/mcp") || path.StartsWithSegments("/login") ||
                    path.StartsWithSegments("/signin-oidc") ||
                    !HttpMethods.IsGet(context.Request.Method) ||
                        context.Request.Headers.ContainsKey("Authorization"))
                    throw new Rejection("forbidden");
                if (path.StartsWithSegments("/api"))
                {
                    if (!System.Text.RegularExpressions.Regex.IsMatch(path.Value ?? "",
                       @"^/api/v1/(me|projects(/[0-9a-f-]+(/(metric-discovery|" +
                        @"metrics(/[a-z0-9_]+(/values)?)?|" +
                        @"dashboards(/names|/[0-9a-f-]+(/widgets/[0-9a-f-]+/data|" +
                        @"/pages/[0-9a-f-]+/series)?)?))?)?)$") ||
                       context.Request.Query.ContainsKey("draft"))
                        throw new Rejection("forbidden");
                    context.User = new System.Security.Claims.ClaimsPrincipal(
                        new System.Security.Claims.ClaimsIdentity(
                        [new("iss", config.Issuer), new("sub", "reader"), new("name", "Demo visitor")],
                            "demo"));
                }
                await next();
            });
        }
        else
            app.UseAuthentication();
        app.MapGet("/login", (string? returnTo) =>
        {
            var destination = returnTo != null && System.Text.RegularExpressions.Regex.IsMatch(
                returnTo, RETURN_PATH, System.Text.RegularExpressions.RegexOptions.CultureInvariant)
                ? returnTo : "/";
            return Results.Challenge(new AuthenticationProperties { RedirectUri = destination }, ["oidc"]);
        });
        app.Use(async (context, next) =>
        {
            var request = context.Request;
            var mcp = request.Path.StartsWithSegments("/mcp");
            if (mcp || request.Path.StartsWithSegments("/api"))
            {
                if (request.ContentLength > MAX_BODY_BYTES)
                    throw new Rejection("too_large");
                var bearer = mcp || request.Headers.ContainsKey("Authorization");
                if (bearer)
                {
                    var resource = mcp ? (request.Path.StartsWithSegments("/mcp/author") ? "mcp/author" :
                        request.Path.StartsWithSegments("/mcp/admin") ? "mcp/admin" :
                        "mcp/client") : "api";
                    var result = await context.AuthenticateAsync(resource);
                    if (!result.Succeeded)
                    {
                        context.Response.Headers.WWWAuthenticate =
                            $"Bearer resource_metadata=\"{config.Origin}" +
                            $"/.well-known/oauth-protected-resource/{resource}\"";
                        throw new Rejection("unauthorized");
                    }
                    context.User = result.Principal!;
                }
                if (context.User.Identity?.IsAuthenticated != true)
                {
                    context.Response.Headers.WWWAuthenticate =
                        $"Bearer resource_metadata=\"{config.Origin}" +
                            $"/.well-known/oauth-protected-resource/api\"";
                    throw new Rejection("unauthorized");
                }
                if (!bearer && !HttpMethods.IsGet(request.Method))
                    await app.Services.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
                context.Response.Headers.CacheControl = "no-store";
            }
            await next();
        });
        app.MapOpenApi();
        var api = app.MapGroup("/api/v1");
        HttpApi.Projects(api, config.AllowPublicViewing && !config.Demo, tag);
        static bool ValidOrigin(string origin, bool local)
        {
            return Uri.TryCreate(origin, UriKind.Absolute, out var uri) &&
            string.IsNullOrEmpty(uri.UserInfo) && string.IsNullOrEmpty(uri.Query) &&
                string.IsNullOrEmpty(uri.Fragment) &&
                (uri.Scheme == Uri.UriSchemeHttps || local && uri.IsLoopback &&
                    uri.Scheme == Uri.UriSchemeHttp);
        }

        ReviewRoutes.Map(api);
        AlertRoutes.Map(api);
        ViewRoutes.Map(api);
        QualityRoutes.Map(api);
        ProposalRoutes.Map(api);
        WorkspaceRoutes.Map(api);
        DataRoutes.Map(api);
        MetricRoutes.Map(api);
        ReportRoutes.Map(api);
        DecisionRoutes.Map(api);
        BoardRoutes.Map(api);
        GrantRoutes.Map(api);
        if (!config.Demo)
        {
            PublicRoutes.Map(app.MapGroup("/public/v2/projects/{projectId:guid}"));
            app.MapGet("/public/v1/{**legacy}", (HttpContext context) =>
            {
                context.Response.Headers.CacheControl = "no-store";
                return Results.Problem(statusCode: StatusCodes.Status410Gone,
                    title: "Public v1 retired. Ask a project administrator for an approved link.");
            }).ExcludeFromDescription();
        }
        foreach (var resource in new[] { "api", "mcp/client", "mcp/admin", "mcp/author" })
        {
            if (resource != "api")
                app.MapMcp("/" + resource);
            app.MapGet("/.well-known/oauth-protected-resource/" + resource,
                () => new ProtectedResource(config.Origin + "/" + resource, [config.Issuer]));
        }
        await app.RunAsync();
    }

    private static void Monitor<T>(IServiceCollection services, Func<T, CancellationToken, Task> scan)
        where T : class
    {
        // Each loop owns its timer. A blocked receiver must never stall metric checks.
        services.AddSingleton<IHostedService>(provider => new QualityMonitor(async token =>
        {
            await using var scope = provider.CreateAsyncScope();
            await scan(scope.ServiceProvider.GetRequiredService<T>(), token);
        }, provider.GetRequiredService<ILogger<QualityMonitor>>()));
    }

    private static void ConfigureAuthentication(IServiceCollection services, IdentityOptions config, bool dev)
    {
        services.AddOptions<CookieAuthenticationOptions>("session").Configure<ITicketStore>((o, store) =>
            o.SessionStore = store);
        var auth = services.AddAuthentication("session")
            .AddCookie("session", o =>
            {
                o.Cookie.SecurePolicy = dev ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
                o.Cookie.HttpOnly = true;
                o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
            })
            .AddOpenIdConnect("oidc", o =>
            {
                o.Authority = config.Issuer;
                o.ClientId = config.ClientId;
                o.ClientSecret = config.Secret;
                o.ResponseType = "code";
                o.ResponseMode = "query";
                o.UsePkce = true;
                o.RequireHttpsMetadata = !dev;
                o.MapInboundClaims = false;
                o.SignInScheme = "session";
                o.Events.OnTokenValidated = ctx =>
                {
                    var identity = (System.Security.Claims.ClaimsIdentity)ctx.Principal!.Identity!;
                    if (!identity.HasClaim(c => c.Type == "iss"))
                        identity.AddClaim(new("iss", ctx.SecurityToken.Issuer));
                    return Task.CompletedTask;
                };
                o.ClaimActions.Clear();
                o.TokenValidationParameters.ValidIssuer = config.Issuer;
                if (dev)
                {
                    o.NonceCookie.SameSite = o.CorrelationCookie.SameSite = SameSiteMode.Lax;
                    o.NonceCookie.SecurePolicy = o.CorrelationCookie.SecurePolicy =
                        CookieSecurePolicy.SameAsRequest;
                }
            });
        foreach (var resource in new[] { "api", "mcp/client", "mcp/admin", "mcp/author" })
            auth.AddJwtBearer(resource, o =>
            {
                o.Authority = config.Issuer;
                o.Audience = config.Origin + "/" + resource;
                o.RequireHttpsMetadata = !dev;
                o.MapInboundClaims = false;
                o.TokenValidationParameters.ValidIssuer = config.Issuer;
                o.TokenValidationParameters.ClockSkew = TimeSpan.Zero;
            });
    }

    private const string WORKSPACE_PATH =
        "/{project:regex(^(?!(api|public|mcp|login|logout|signin-oidc|health|version|openapi)$)" +
        "[a-z][a-z0-9_-]*$)}" +
        "/{**path:nonfile}";
    private const string RETURN_PATH = @"\A/(?:#)?[a-z0-9_-]+(?:/[a-zA-Z0-9_~-]+){0,4}/?\z";
}

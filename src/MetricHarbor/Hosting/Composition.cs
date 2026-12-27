using System.Reflection;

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
        await app.RunAsync();
    }
}


using System.Text.Json;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Maps authenticated project operations and idempotent commands.
/// </summary>
internal static class WorkspaceRoutes
{
    /// <summary>
    /// Registers workspace routes under the authenticated API.
    /// </summary>
    /// <param name="api">
    /// Authenticated route group.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var g = api.MapGroup("/projects/{projectId:guid}/workspace");
        g.MapGet("/{action}", async (Guid projectId, string action, HttpContext c,
            IWorkspace workspace, CancellationToken t) =>
            Results.Content(await workspace.RunAsync(c.Caller(), new(projectId), action, null, "{}", t),
                "application/json")).Produces<JsonElement>();
        g.MapPost("/{action}/{request:guid}", async (Guid projectId, string action, Guid request,
            JsonElement input, HttpContext c, IWorkspace workspace, CancellationToken t) =>
        {
            if (input.ValueKind != JsonValueKind.Object)
                throw new Rejection("invalid_request");
            return Results.Content(await workspace.RunAsync(c.Caller(), new(projectId), action, request,
                input.GetRawText(), t), "application/json");
        }).Produces<JsonElement>();
    }
}

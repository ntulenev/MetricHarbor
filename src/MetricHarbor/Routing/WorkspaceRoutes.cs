using System.Text.Json;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;
using MetricHarbor.Transport;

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
        foreach (var action in WorkspaceAction.Panels)
        {
            g.MapGet("/" + action, async (Guid projectId, HttpContext c, IWorkspace workspace,
                int? offset, int? impact, Guid? dataset, CancellationToken t) =>
            {
                if (offset < 0 || impact < 0)
                    throw new Rejection("invalid_request");
                var page = new PanelPage(offset ?? 0, impact ?? 0,
                    dataset.HasValue ? new(dataset.Value) : null);
                return Results.Json<object>(await workspace.RunAsync(c.Caller(),
                    new(projectId), new(action, null, page), t));
            }).Produces<JsonElement>();
        }
        foreach (var action in WorkspaceAction.Commands)
        {
            g.MapPost("/" + action + "/{request:guid}", async (Guid projectId, Guid request,
                JsonElement input, HttpContext c, IWorkspace workspace, CancellationToken t) =>
                {
                    var result = await workspace.RunAsync(c.Caller(), new(projectId),
                        WorkspaceReader.Parse(action, request, input), t);
                    return result is JobReceipt receipt
                        ? Results.Json(new
                        {
                            id = receipt.Id.Value
                        })
                        : Results.Json<object>(result);
                }).Produces<JsonElement>();
        }
    }
}

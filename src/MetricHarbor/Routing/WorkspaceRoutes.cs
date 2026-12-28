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
        g.MapGet("/{action}", async (Guid projectId, string action, HttpContext c,
            IWorkspace workspace, CancellationToken t) =>
            Results.Content(await workspace.RunAsync(c.Caller(), new(projectId), action, null, "{}", t),
                "application/json")).Produces<JsonElement>();
        g.MapPost("/{action}/{request:guid}", async (Guid projectId, string action, Guid request,
            JsonElement input, HttpContext c, IWorkspace workspace, CancellationToken t) =>
        {
            if (input.ValueKind != JsonValueKind.Object)
                throw new Rejection("invalid_request");
            DeliveryChunk? chunk = null;
            if (action is "inspect" or "stage")
            {
                if (!input.TryGetProperty("target", out var target) ||
                    target.ValueKind != JsonValueKind.String ||
                    !target.TryGetGuid(out var id) ||
                    !input.TryGetProperty("schema", out var schema) ||
                    schema.ValueKind != JsonValueKind.Number ||
                    !schema.TryGetInt32(out var version) ||
                    !input.TryGetProperty("rows", out var rows) || rows.ValueKind != JsonValueKind.Array)
                    throw new Rejection("invalid_request");
                var batch = new BatchInput(request, version, [.. rows.EnumerateArray()]);
                Guid? checkpoint = null;
                if (action == "stage")
                {
                    if (!input.TryGetProperty("job", out var job) || job.ValueKind != JsonValueKind.String ||
                        !job.TryGetGuid(out var jobId))
                        throw new Rejection("invalid_request");
                    checkpoint = jobId;
                }
                chunk = new(new(id), checkpoint, batch.Parse());
            }
            return Results.Content(await workspace.RunAsync(c.Caller(), new(projectId), action, request,
                input.GetRawText(), t, chunk), "application/json");
        }).Produces<JsonElement>();
    }
}

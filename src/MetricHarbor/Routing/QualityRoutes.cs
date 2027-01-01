using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Maps authenticated project delivery controls.
/// </summary>
internal static class QualityRoutes
{
    /// <summary>
    /// Registers the quality resource group.
    /// </summary>
    /// <param name="api">
    /// Authenticated API routes.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var group = api.MapGroup("/projects/{projectId:guid}/quality");
        const int DEFAULT_PAGE = 50;
        group.MapGet("/events", (Guid projectId, long? cursor, int? limit, HttpContext c, IQuality quality,
            CancellationToken t) => quality.EventsAsync(c.Caller(), new(projectId), cursor ?? 0,
            limit ?? DEFAULT_PAGE, t));
        group.MapPost("/check", (Guid projectId, HttpContext c, IQuality quality, CancellationToken t) =>
            quality.CheckAsync(c.Caller(), new(projectId), t));
        group.MapPost("/rules/{dataset:guid}/history", (Guid projectId, Guid dataset, DateOnly from,
            HttpContext c, IQuality quality, CancellationToken t) =>
            quality.ExtendAsync(c.Caller(), new(projectId), new(dataset), from, c.Expected(), t));
        group.MapGet("/issues", (Guid projectId, bool? closed, HttpContext c, IQuality quality,
            CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            return quality.IssuesAsync(c.Caller(), new(projectId), closed ?? false, offset, limit, t);
        });
        group.MapGet("/issues/{id:guid}", (Guid projectId, Guid id, HttpContext c, IQuality quality,
            CancellationToken t) => quality.FindAsync(c.Caller(), new(projectId), new(id), t));
        group.MapGet("/issues/{id:guid}/history", (Guid projectId, Guid id, HttpContext c, IQuality quality,
            CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            return quality.HistoryAsync(c.Caller(), new(projectId), new(id), offset, limit, t);
        });
        group.MapPut("/issues/{id:guid}", async (Guid projectId, Guid id, IssueChange input,
            HttpContext c, IQuality quality, CancellationToken t) =>
        {
            var updated = await quality.ChangeAsync(c.Caller(), new(projectId), new(id), input,
                c.Expected(), t);
            return c.Reply(updated, updated.Revision);
        }).Produces<QualityIssue>();
        group.MapGet("/rules", (Guid projectId, HttpContext c, IQuality quality, CancellationToken t) =>
            quality.RulesAsync(c.Caller(), new(projectId), t));
        group.MapPut("/rules/{dataset:guid}", async (Guid projectId, Guid dataset, DeliveryRule input,
            HttpContext c, IQuality quality, CancellationToken t) =>
        {
            var updated = await quality.ConfigureAsync(c.Caller(), new(projectId), new(dataset), input,
                c.Expected(), t);
            return c.Reply(updated, updated.Revision);
        }).Produces<DeliverySchedule>();
    }
}

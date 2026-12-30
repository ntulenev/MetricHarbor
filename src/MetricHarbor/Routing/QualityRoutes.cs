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

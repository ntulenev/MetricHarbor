using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Routes authenticated project reviews and schedule changes.
/// </summary>
internal static class ReviewRoutes
{
    /// <summary>
    /// Maps review resources under each project.
    /// </summary>
    /// <param name="api">
    /// Authenticated API group.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        api.MapGet("/projects/{projectId:guid}/sharing-inventory", (Guid projectId, HttpContext c,
            IReviews reviews, CancellationToken t) => reviews.InventoryAsync(c.Caller(), new(projectId), t));
        var group = api.MapGroup("/projects/{projectId:guid}/reviews");
        group.MapGet("", (Guid projectId, HttpContext c, IReviews reviews,
            CancellationToken t) => reviews.ListAsync(c.Caller(), new(projectId), t));
        group.MapGet("/capacity", (Guid projectId, HttpContext c, IReviews reviews,
            CancellationToken t) => reviews.CapacityAsync(c.Caller(), new(projectId), t));
        group.MapGet("/inbox", (Guid projectId, HttpContext c, IReviews reviews,
            CancellationToken t) => reviews.FeedAsync(c.Caller(), new(projectId), true, c.Window(), t));
        group.MapGet("/notifications", (Guid projectId, HttpContext c, IReviews reviews,
            CancellationToken t) => reviews.FeedAsync(c.Caller(), new(projectId), false, c.Window(), t));
        group.MapPost("/notifications", (Guid projectId, bool enabled, HttpContext c,
            IReviews reviews, CancellationToken t) =>
            reviews.SubscribeAsync(c.Caller(), new(projectId), enabled, t));
        group.MapPost("/{view:guid}/preview", (Guid projectId, Guid view, HttpContext c,
            ReviewScheduleInput input, IReviews reviews, CancellationToken t) =>
            reviews.PreviewAsync(c.Caller(), new(projectId), new(view), new(input.Frequency, true),
                input.ViewRevision, input.Publication, c.Expected(), t));
        group.MapPut("/{view:guid}", async (Guid projectId, Guid view, HttpContext c,
            ReviewScheduleInput input, IReviews reviews, CancellationToken t) =>
        {
            var result = await reviews.ConfigureAsync(c.Caller(), new(projectId), new(view),
                new(input.Frequency, input.Enabled), input.ViewRevision, input.Publication, c.Expected(), t);
            return c.Reply(result, result.Revision);
        }).Produces<ReviewSchedule>();
    }
}

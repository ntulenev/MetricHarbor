using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Maps project monitor policies and private operator actions.
/// </summary>
internal static class AlertRoutes
{
    /// <summary>
    /// Registers alert resources.
    /// </summary>
    /// <param name="api">
    /// Authenticated route group.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        const int DEFAULT_PAGE = 50;
        var group = api.MapGroup("/projects/{projectId:guid}/alerts");
        group.MapGet("/markers/{board:guid}", (Guid projectId, Guid board, HttpContext c,
            IAlerts service, CancellationToken t) =>
            service.MarkersAsync(c.Caller(), new(projectId), new(board), t));
        group.MapGet("/subscriptions", (Guid projectId, HttpContext c, INotifications service,
            CancellationToken t) => service.ListAsync(c.Caller(), new(projectId), t));
        group.MapPut("/subscriptions/{alias}", async (Guid projectId, string alias, AlertSubscription input,
            HttpContext c, INotifications service, CancellationToken t) =>
        {
            var result = await service.UpdateAsync(c.Caller(), new(projectId), alias, input, c.Expected(), t);
            return c.Reply(result, result.Revision);
        }).Produces<AlertChannel>();
        group.MapGet("", (Guid projectId, HttpContext c, IAlerts service, CancellationToken t) =>
            service.ListAsync(c.Caller(), new(projectId), t));
        group.MapPost("/check", (Guid projectId, HttpContext c, IAlerts service, CancellationToken t) =>
            service.CheckAsync(c.Caller(), new(projectId), t));
        group.MapPut("/{key}/{version:int}/rule", async (Guid projectId, string key, int version,
            AlertRule rule, HttpContext c, IAlerts service, CancellationToken t) =>
        {
            var result = await service.ConfigureAsync(c.Caller(), new(projectId), new(key), version, rule,
                c.Expected(), t);
            return c.Reply(result, result.Revision);
        }).Produces<AlertWatch>();
        group.MapPut("/{key}/{version:int}/action", async (Guid projectId, string key, int version,
            AlertAction action, HttpContext c, IAlerts service, CancellationToken t) =>
        {
            var result = await service.ChangeAsync(c.Caller(), new(projectId), new(key), version, action,
                c.Expected(), t);
            return c.Reply(result, result.Revision);
        }).Produces<AlertWatch>();
        group.MapGet("/{key}/{version:int}/history", (Guid projectId, string key, int version,
            int? cursor, int? limit, HttpContext c, IAlerts service, CancellationToken t) =>
            service.HistoryAsync(c.Caller(), new(projectId), new(key), version, cursor ?? 0,
                limit ?? DEFAULT_PAGE, t));
    }
}

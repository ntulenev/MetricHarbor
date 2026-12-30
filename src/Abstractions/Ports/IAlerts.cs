using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Private project monitoring and incident management.
/// </summary>
public interface IAlerts
{
    /// <summary>
    /// Gets nonprivate markers for published dashboard pins.
    /// </summary>
    /// <param name="actor">
    /// Authenticated project member.
    /// </param>
    /// <param name="project">
    /// Project scope.
    /// </param>
    /// <param name="board">
    /// Published dashboard.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Recent transitions and active states.
    /// </returns>
    Task<AlertMarker[]> MarkersAsync(Actor actor, ProjectId project, DashboardId board,
        CancellationToken token);

    /// <summary>
    /// Lists project monitors.
    /// </summary>
    /// <param name="actor">
    /// Request identity.
    /// </param>
    /// <param name="project">
    /// Project boundary.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Current monitors.
    /// </returns>
    Task<AlertWatch[]> ListAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Configures a pinned metric version.
    /// </summary>
    /// <param name="actor">
    /// Request identity.
    /// </param>
    /// <param name="project">
    /// Project boundary.
    /// </param>
    /// <param name="key">
    /// Metric code.
    /// </param>
    /// <param name="version">
    /// Pinned version.
    /// </param>
    /// <param name="rule">
    /// Evaluation policy.
    /// </param>
    /// <param name="expected">
    /// Write revision.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Saved policy.
    /// </returns>
    Task<AlertWatch> ConfigureAsync(Actor actor, ProjectId project, MetricKey key, int version,
        AlertRule rule, long expected, CancellationToken token);

    /// <summary>
    /// Triages an active incident.
    /// </summary>
    /// <param name="actor">
    /// Request identity.
    /// </param>
    /// <param name="project">
    /// Project boundary.
    /// </param>
    /// <param name="key">
    /// Metric code.
    /// </param>
    /// <param name="version">
    /// Pinned version.
    /// </param>
    /// <param name="action">
    /// Action.
    /// </param>
    /// <param name="expected">
    /// Write revision.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Updated monitor.
    /// </returns>
    Task<AlertWatch> ChangeAsync(Actor actor, ProjectId project, MetricKey key, int version,
        AlertAction action, long expected, CancellationToken token);

    /// <summary>
    /// Returns private history.
    /// </summary>
    /// <param name="actor">
    /// Request identity.
    /// </param>
    /// <param name="project">
    /// Project boundary.
    /// </param>
    /// <param name="key">
    /// Metric code.
    /// </param>
    /// <param name="version">
    /// Pinned version.
    /// </param>
    /// <param name="offset">
    /// Offset.
    /// </param>
    /// <param name="limit">
    /// Page size.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Requested entries.
    /// </returns>
    Task<AlertEvent[]> HistoryAsync(Actor actor, ProjectId project, MetricKey key, int version,
        int offset, int limit, CancellationToken token);

    /// <summary>
    /// Rechecks the latest completed day.
    /// </summary>
    /// <param name="actor">
    /// Request identity.
    /// </param>
    /// <param name="project">
    /// Project boundary.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Current results.
    /// </returns>
    Task<AlertWatch[]> CheckAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Processes due monitors.
    /// </summary>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Scan completion.
    /// </returns>
    Task ScanAsync(CancellationToken token);
}

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Project scoped monitors and append only transitions.
/// </summary>
public interface IAlertStore
{
    /// <summary>
    /// Loads the bounded set of monitors.
    /// </summary>
    /// <param name="project">
    /// Tenant boundary.
    /// </param>
    /// <returns>
    /// Current revisions.
    /// </returns>
    Task<AlertWatch[]> ListAsync(ProjectId project);

    /// <summary>
    /// Finds projects with pending checks.
    /// </summary>
    /// <returns>
    /// Active tenant identifiers and the oldest due instant for each scan.
    /// </returns>
    Task<(ProjectId Project, DateTime DueAt)[]> DueAsync();

    /// <summary>
    /// Writes state and optional transition together.
    /// </summary>
    /// <param name="project">
    /// Tenant boundary.
    /// </param>
    /// <param name="watch">
    /// New monitor.
    /// </param>
    /// <param name="entry">
    /// Recorded transition.
    /// </param>
    /// <param name="next">
    /// Next scan time.
    /// </param>
    /// <returns>
    /// Completion of both writes.
    /// </returns>
    Task SaveAsync(ProjectId project, AlertWatch watch, AlertEvent? entry, DateTime? next);

    /// <summary>
    /// Pages private history in reverse order.
    /// </summary>
    /// <param name="project">
    /// Tenant boundary.
    /// </param>
    /// <param name="watch">
    /// Pinned metric.
    /// </param>
    /// <param name="offset">
    /// Offset.
    /// </param>
    /// <param name="limit">
    /// Page size.
    /// </param>
    /// <returns>
    /// History entries.
    /// </returns>
    Task<AlertEvent[]> HistoryAsync(ProjectId project, AlertWatch watch, int offset, int limit);
}

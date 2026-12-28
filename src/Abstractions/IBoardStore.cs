using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists independent immutable dashboard snapshots and their metric dependencies.
/// </summary>
public interface IBoardStore
{
    /// <summary>
    /// Loads active dashboard snapshots.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="published">
    /// Published.
    /// </param>
    /// <param name="dashboard">
    /// Optional dashboard for targeted published or draft reads.
    /// </param>
    /// <param name="offset">
    /// Number of accessible records to skip in stable display order.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return, or null for an unbounded internal operation.
    /// </param>
    /// <returns>
    /// Published or draft revisions.
    /// </returns>
    Task<Dashboard[]> ListAsync(ProjectId project, bool published, DashboardId? dashboard = null,
        int offset = 0, int? limit = null);

    /// <summary>
    /// Writes a snapshot and advances the matching pointers.
    /// </summary>
    /// <param name="state">
    /// Current project state.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task SaveAsync(Dashboard state);
}

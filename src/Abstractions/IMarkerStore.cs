using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Published monitor projection.
/// </summary>
public interface IMarkerStore
{
    /// <summary>
    /// Restricts markers to pins in the live publication.
    /// </summary>
    /// <param name="project">
    /// Project scope.
    /// </param>
    /// <param name="board">
    /// Published dashboard.
    /// </param>
    /// <returns>
    /// Active and recent transitions.
    /// </returns>
    Task<AlertMarker[]> MarkersAsync(ProjectId project, DashboardId board);
}

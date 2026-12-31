using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Invalidates obsolete review approvals inside the transaction that changed the project.
/// </summary>
public interface IReviewGuard
{
    /// <summary>
    /// Suspends affected schedules while preserving their original owner and capture history.
    /// </summary>
    /// <param name="project">
    /// Project whose write lock the caller holds.
    /// </param>
    /// <param name="actor">
    /// Actor responsible for the change.
    /// </param>
    /// <param name="channel">
    /// Source of the change for audit.
    /// </param>
    /// <returns>
    /// Completion of all required suspensions.
    /// </returns>
    Task InvalidateAsync(ProjectId project, string actor, string channel);
}

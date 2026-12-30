using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Manages private calendar checks for project datasets.
/// </summary>
public interface IQuality
{
    /// <summary>
    /// Lists configured checks visible in project health.
    /// </summary>
    /// <param name="actor">
    /// Authenticated member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Configured schedules.
    /// </returns>
    Task<DeliverySchedule[]> RulesAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Replaces a calendar rule and evaluates the latest due period.
    /// </summary>
    /// <param name="actor">
    /// Authenticated member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="dataset">
    /// Target dataset.
    /// </param>
    /// <param name="rule">
    /// Requested coverage.
    /// </param>
    /// <param name="expected">
    /// Current schedule revision.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Updated schedule.
    /// </returns>
    Task<DeliverySchedule> ConfigureAsync(Actor actor, ProjectId project, DatasetId dataset,
        DeliveryRule rule, long expected, CancellationToken token);
}

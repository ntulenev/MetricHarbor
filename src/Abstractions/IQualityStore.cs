using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists project delivery schedules and reads calendar coverage.
/// </summary>
public interface IQualityStore
{
    /// <summary>
    /// Reads schedules within a project.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <returns>
    /// Configured schedules.
    /// </returns>
    Task<DeliverySchedule[]> RulesAsync(ProjectId project);

    /// <summary>
    /// Persists a checked schedule.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="schedule">
    /// Current rule and latest result.
    /// </param>
    /// <returns>
    /// A task that completes after the operation.
    /// </returns>
    Task SaveAsync(ProjectId project, DeliverySchedule schedule);

    /// <summary>
    /// Reads counts, required groups and the associated delivery.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="dataset">
    /// Target dataset.
    /// </param>
    /// <param name="rule">
    /// Coverage requirements.
    /// </param>
    /// <param name="window">
    /// Half-open UTC interval.
    /// </param>
    /// <returns>
    /// Evidence for the reporting window.
    /// </returns>
    Task<WindowCoverage> CoverageAsync(ProjectId project, DatasetId dataset, DeliveryRule rule,
        ReportingWindow window);
}

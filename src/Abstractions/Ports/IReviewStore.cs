using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Stores recurring reviews inside the current project transaction.
/// </summary>
public interface IReviewStore
{
    /// <summary>
    /// Lists configured views.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <returns>
    /// Current schedules.
    /// </returns>
    Task<ReviewSchedule[]> ListAsync(ProjectId project);

    /// <summary>
    /// Finds the next bounded batch.
    /// </summary>
    /// <param name="now">
    /// UTC evaluation time.
    /// </param>
    /// <returns>
    /// Due identifiers.
    /// </returns>
    Task<ReviewDue[]> DueAsync(DateTime now);

    /// <summary>
    /// Checks that the schedule owner is still eligible.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="owner">
    /// Approving administrator.
    /// </param>
    /// <returns>
    /// Whether the owner remains active.
    /// </returns>
    Task<bool> ActiveAsync(ProjectId project, UserId owner);

    /// <summary>
    /// Stores the next evaluation time with the schedule.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="owner">
    /// Approving administrator.
    /// </param>
    /// <param name="state">
    /// Validated schedule.
    /// </param>
    /// <param name="retry">
    /// Override after a transient failure.
    /// </param>
    /// <returns>
    /// Completion of the write.
    /// </returns>
    Task SaveAsync(ProjectId project, UserId owner, ReviewSchedule state, DateTime? retry);

    /// <summary>
    /// Finds an existing run after a pause or restart.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="state">
    /// Approved schedule.
    /// </param>
    /// <param name="end">
    /// Exclusive cutoff.
    /// </param>
    /// <returns>
    /// Existing edition identifier, if prepared.
    /// </returns>
    Task<EditionId?> PriorAsync(ProjectId project, ReviewSchedule state, DateOnly end);

    /// <summary>
    /// Records one successful draft per scheduled period.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="completed">
    /// Schedule after the capture.
    /// </param>
    /// <returns>
    /// Completion of the insert.
    /// </returns>
    Task RecordAsync(ProjectId project, ReviewSchedule completed);
}

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Stores recurring reviews inside the current project transaction.
/// </summary>
public interface IReviewStore
{
    /// <summary>
    /// Reads status, correction presence and expiration without fetching report payloads.
    /// </summary>
    /// <param name="project">
    /// Current project.
    /// </param>
    /// <param name="now">
    /// UTC time for retained editions.
    /// </param>
    /// <returns>
    /// One entry per occupied slot.
    /// </returns>
    Task<ReportSlot[]> SlotsAsync(ProjectId project, DateTime now);

    /// <summary>
    /// Stops a schedule after a team view change without changing its approving owner.
    /// </summary>
    /// <param name="project">
    /// Current project.
    /// </param>
    /// <param name="state">
    /// Paused schedule.
    /// </param>
    /// <returns>
    /// Completion of the write.
    /// </returns>
    Task SuspendAsync(ProjectId project, ReviewSchedule state);

    /// <summary>
    /// Finds a single schedule, optionally pinned to the revision selected by the worker.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="view">
    /// Stored team selection identifier.
    /// </param>
    /// <param name="revision">
    /// Required revision when processing a queued item.
    /// </param>
    /// <returns>
    /// Matching schedule, if present.
    /// </returns>
    Task<ReviewSchedule?> FindAsync(ProjectId project, ViewId view, long? revision = null);

    /// <summary>
    /// Checks the current source, owner and zone of enabled schedules only.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <returns>
    /// Enabled schedules and whether each still has its approved prerequisites.
    /// </returns>
    Task<(ReviewSchedule Schedule, bool Eligible)[]> EnabledAsync(ProjectId project);

    /// <summary>
    /// Lists paused views with a bounded history for retired selections.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <returns>
    /// Current schedules.
    /// </returns>
    Task<ReviewSchedule[]> PausedAsync(ProjectId project);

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
    /// <param name="dueAt">
    /// UTC eligibility time or null when paused.
    /// </param>
    /// <returns>
    /// Completion of the write.
    /// </returns>
    Task SaveAsync(ProjectId project, UserId owner, ReviewSchedule state, DateTime? dueAt);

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

    /// <summary>
    /// Gets authorized report summaries for a single project.
    /// </summary>
    /// <param name="project">
    /// Current project.
    /// </param>
    /// <param name="user">
    /// Member requesting updates.
    /// </param>
    /// <param name="drafts">
    /// Whether to show pending drafts.
    /// </param>
    /// <param name="now">
    /// UTC clock.
    /// </param>
    /// <param name="window">
    /// Validated cursor and page size.
    /// </param>
    /// <returns>
    /// Recent report summaries.
    /// </returns>
    Task<ReviewFeed> FeedAsync(ProjectId project, UserId user, bool drafts, DateTime now,
        (int Cursor, int Limit) window);

    /// <summary>
    /// Persists or removes the notification preference.
    /// </summary>
    /// <param name="project">
    /// Current project.
    /// </param>
    /// <param name="user">
    /// Current member.
    /// </param>
    /// <param name="enabled">
    /// Subscribe to new reports.
    /// </param>
    /// <returns>
    /// Completion of the preference change.
    /// </returns>
    Task SubscribeAsync(ProjectId project, UserId user, bool enabled);
}

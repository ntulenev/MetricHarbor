using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Manages recurring team reviews without enabling automatic publication.
/// </summary>
public interface IReviews
{
    /// <summary>
    /// Summarizes current publications without changing a public link.
    /// </summary>
    /// <param name="actor">
    /// Project administrator.
    /// </param>
    /// <param name="project">
    /// Project being reviewed.
    /// </param>
    /// <param name="token">
    /// Cancellation request.
    /// </param>
    /// <returns>
    /// Current project sharing inventory.
    /// </returns>
    Task<SharingInventory> InventoryAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Returns report capacity before preparing a draft or configuring a schedule.
    /// </summary>
    /// <param name="actor">
    /// Project editor or administrator.
    /// </param>
    /// <param name="project">
    /// Current project.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Retained usage and enabled schedule demand.
    /// </returns>
    Task<ReportCapacity> CapacityAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Lists schedules for the review inbox.
    /// </summary>
    /// <param name="actor">
    /// Requesting member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="token">
    /// Cancellation request.
    /// </param>
    /// <returns>
    /// Active and paused schedules.
    /// </returns>
    Task<ReviewSchedule[]> ListAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Previews the calendar after approving a recurring capture.
    /// </summary>
    /// <param name="actor">
    /// Requesting member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="view">
    /// Saved team selection.
    /// </param>
    /// <param name="cadence">
    /// Requested calendar.
    /// </param>
    /// <param name="viewRevision">
    /// Reviewed team view revision when enabling the schedule.
    /// </param>
    /// <param name="publication">
    /// Reviewed publication when enabling the schedule.
    /// </param>
    /// <param name="expected">
    /// Current revision.
    /// </param>
    /// <param name="token">
    /// Cancellation request.
    /// </param>
    /// <returns>
    /// Projected occupancy and first conflict without reserving any slots.
    /// </returns>
    Task<ReportCapacity> PreviewAsync(Actor actor, ProjectId project, ViewId view,
        ReviewCadence cadence, long? viewRevision, long? publication, long expected,
        CancellationToken token);

    /// <summary>
    /// Approves or pauses recurring captures.
    /// </summary>
    /// <param name="actor">
    /// Requesting member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="view">
    /// Saved team selection.
    /// </param>
    /// <param name="cadence">
    /// Requested calendar.
    /// </param>
    /// <param name="viewRevision">
    /// Reviewed team view revision when enabling the schedule.
    /// </param>
    /// <param name="publication">
    /// Reviewed publication when enabling the schedule.
    /// </param>
    /// <param name="expected">
    /// Current revision.
    /// </param>
    /// <param name="token">
    /// Cancellation request.
    /// </param>
    /// <returns>
    /// Saved schedule.
    /// </returns>
    Task<ReviewSchedule> ConfigureAsync(Actor actor, ProjectId project, ViewId view,
        ReviewCadence cadence, long? viewRevision, long? publication, long expected,
        CancellationToken token);

    /// <summary>
    /// Prepares the next batch of due drafts.
    /// </summary>
    /// <param name="token">
    /// Host shutdown signal.
    /// </param>
    /// <returns>
    /// Completion of this pass.
    /// </returns>
    Task ScanAsync(CancellationToken token);

    /// <summary>
    /// Loads drafts for editors or publication notices for members.
    /// </summary>
    /// <param name="actor">
    /// Requesting member.
    /// </param>
    /// <param name="project">
    /// Current project.
    /// </param>
    /// <param name="drafts">
    /// Use the editor queue.
    /// </param>
    /// <param name="window">
    /// Validated cursor and page size.
    /// </param>
    /// <param name="token">
    /// Cancellation request.
    /// </param>
    /// <returns>
    /// Visible reports.
    /// </returns>
    Task<ReviewFeed> FeedAsync(Actor actor, ProjectId project, bool drafts, (int Cursor, int Limit) window,
        CancellationToken token);

    /// <summary>
    /// Changes the current member notification preference.
    /// </summary>
    /// <param name="actor">
    /// Requesting member.
    /// </param>
    /// <param name="project">
    /// Current project.
    /// </param>
    /// <param name="enabled">
    /// Subscribe to new reports.
    /// </param>
    /// <param name="token">
    /// Cancellation request.
    /// </param>
    /// <returns>
    /// Current notification state.
    /// </returns>
    Task<bool> SubscribeAsync(Actor actor, ProjectId project, bool enabled, CancellationToken token);
}

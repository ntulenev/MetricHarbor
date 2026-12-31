using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Manages recurring team reviews without enabling automatic publication.
/// </summary>
public interface IReviews
{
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
        ReviewCadence cadence, long expected, CancellationToken token);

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
}

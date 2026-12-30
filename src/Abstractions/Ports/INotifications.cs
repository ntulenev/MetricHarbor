using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Controls project notification preferences and delivery.
/// </summary>
public interface INotifications
{
    /// <summary>
    /// Gets the approved destinations.
    /// </summary>
    /// <param name="actor">
    /// Administrator.
    /// </param>
    /// <param name="project">
    /// Project scope.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Delivery status.
    /// </returns>
    Task<AlertChannel[]> ListAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Changes subscription settings.
    /// </summary>
    /// <param name="actor">
    /// Administrator.
    /// </param>
    /// <param name="project">
    /// Project scope.
    /// </param>
    /// <param name="alias">
    /// Approved route.
    /// </param>
    /// <param name="input">
    /// Settings.
    /// </param>
    /// <param name="expected">
    /// Write revision.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Saved preferences.
    /// </returns>
    Task<AlertChannel> UpdateAsync(Actor actor, ProjectId project, string alias, AlertSubscription input,
        long expected, CancellationToken token);

    /// <summary>
    /// Dispatches pending notifications.
    /// </summary>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Dispatch completion.
    /// </returns>
    Task DispatchAsync(CancellationToken token);
}

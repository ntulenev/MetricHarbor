using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists consent and durable notification progress.
/// </summary>
public interface IAlertSubscriptions
{
    /// <summary>
    /// Gets the current preference.
    /// </summary>
    /// <param name="project">
    /// Project scope.
    /// </param>
    /// <param name="alias">
    /// Route alias.
    /// </param>
    /// <param name="kind">
    /// Delivery transport.
    /// </param>
    /// <returns>
    /// Preference or disabled default.
    /// </returns>
    Task<AlertChannel> ReadAsync(ProjectId project, string alias, string kind);

    /// <summary>
    /// Saves preferences and starts a fresh cursor.
    /// </summary>
    /// <param name="project">
    /// Project scope.
    /// </param>
    /// <param name="channel">
    /// New settings.
    /// </param>
    /// <returns>
    /// Write completion.
    /// </returns>
    Task SaveAsync(ProjectId project, AlertChannel channel);

    /// <summary>
    /// Leases available transitions.
    /// </summary>
    /// <param name="project">
    /// Project scope.
    /// </param>
    /// <param name="channel">
    /// Current subscription.
    /// </param>
    /// <param name="now">
    /// Current UTC instant.
    /// </param>
    /// <returns>
    /// Batch if available.
    /// </returns>
    Task<AlertBatch?> LeaseAsync(ProjectId project, AlertChannel channel, DateTime now);

    /// <summary>
    /// Advances a live cursor after delivery.
    /// </summary>
    /// <param name="batch">
    /// Claimed batch.
    /// </param>
    /// <param name="now">
    /// UTC instant.
    /// </param>
    /// <returns>
    /// Write completion.
    /// </returns>
    Task CompleteAsync(AlertBatch batch, DateTime now);
}

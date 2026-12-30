using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Operator approved destinations and outbound delivery.
/// </summary>
public interface IAlertDelivery
{
    /// <summary>
    /// Lists preconfigured routes without disclosing addresses.
    /// </summary>
    /// <returns>
    /// Project and alias pairs.
    /// </returns>
    IReadOnlyList<AlertRoute> Routes();

    /// <summary>
    /// Delivers a single digest.
    /// </summary>
    /// <param name="batch">
    /// Leased transitions.
    /// </param>
    /// <param name="token">
    /// Cancellation.
    /// </param>
    /// <returns>
    /// Delivery completion.
    /// </returns>
    Task SendAsync(AlertBatch batch, CancellationToken token);
}

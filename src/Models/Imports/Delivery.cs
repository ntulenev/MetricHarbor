namespace MetricHarbor.Models;

/// <summary>
/// Associates the idempotency fingerprint with a safe result.
/// </summary>
/// <param name="Fingerprint">
/// Canonical digest.
/// </param>
/// <param name="Receipt">
/// Original response.
/// </param>
public sealed record Delivery(string Fingerprint, Receipt Receipt);

namespace MetricHarbor.Models;

/// <summary>
/// Public configuration view with destination secrets excluded.
/// </summary>
/// <param name="Alias">
/// Operator configured alias.
/// </param>
/// <param name="Kind">
/// Email or webhook.
/// </param>
/// <param name="Subscription">
/// Project preference.
/// </param>
/// <param name="Revision">
/// Configuration revision.
/// </param>
/// <param name="LastSent">
/// Most recent successful delivery.
/// </param>
/// <param name="Retrying">
/// Whether a retry is pending.
/// </param>
public sealed record AlertChannel(string Alias, string Kind, AlertSubscription Subscription, long Revision,
    DateTime? LastSent = null, bool Retrying = false);

namespace MetricHarbor.Models;

/// <summary>
/// Minimal outbound transition without triage details.
/// </summary>
/// <param name="Sequence">
/// Stable project event sequence.
/// </param>
/// <param name="Key">
/// Metric code.
/// </param>
/// <param name="Version">
/// Pinned definition.
/// </param>
/// <param name="Severity">
/// Severity at detection.
/// </param>
/// <param name="Kind">
/// Lifecycle transition.
/// </param>
/// <param name="Day">
/// Dataset day.
/// </param>
public sealed record AlertNotice(long Sequence, MetricKey Key, int Version, string Severity, string Kind,
    DateOnly Day);

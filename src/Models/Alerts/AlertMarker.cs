namespace MetricHarbor.Models;

/// <summary>
/// Published metric context without values or private triage fields.
/// </summary>
/// <param name="Metric">
/// Published metric.
/// </param>
/// <param name="Version">
/// Pinned definition.
/// </param>
/// <param name="Severity">
/// Metric level severity.
/// </param>
/// <param name="Kind">
/// Current state or past transition.
/// </param>
/// <param name="Day">
/// Dataset day.
/// </param>
/// <param name="EvaluatedDay">
/// Most recent evaluated day for an active rule or the day of a past transition.
/// </param>
public sealed record AlertMarker(MetricId Metric, int Version, string Severity, string Kind,
    DateOnly Day, DateOnly EvaluatedDay);

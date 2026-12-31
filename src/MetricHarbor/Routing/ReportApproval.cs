namespace MetricHarbor;

/// <summary>
/// Carries the explanation that becomes visible with an incomplete report.
/// </summary>
/// <param name="Reason">
/// Reader-facing explanation, required when measurements are missing or stale.
/// </param>
public sealed record ReportApproval(string? Reason);

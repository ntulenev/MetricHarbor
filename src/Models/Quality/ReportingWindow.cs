namespace MetricHarbor.Models;

/// <summary>
/// One local calendar period with exclusive UTC end and an elapsed grace interval.
/// </summary>
/// <param name="Start">
/// First local date.
/// </param>
/// <param name="From">
/// Inclusive UTC boundary.
/// </param>
/// <param name="Until">
/// Exclusive UTC boundary.
/// </param>
/// <param name="Due">
/// First instant when missing observations are actionable.
/// </param>
public sealed record ReportingWindow(DateOnly Start, DateTime From, DateTime Until, DateTime Due);

namespace MetricHarbor.Models;

/// <summary>
/// Current health of a captured metric and period, independent of immutable capture-time coverage.
/// </summary>
/// <param name="Title">
/// Widget title at capture.
/// </param>
/// <param name="Metric">
/// Metric used by this widget.
/// </param>
/// <param name="Version">
/// Captured metric version.
/// </param>
/// <param name="From">
/// First local day of the effective reading.
/// </param>
/// <param name="To">
/// First day outside the reading.
/// </param>
/// <param name="AlertSince">
/// First day of the active metric alert, if it overlaps this period.
/// </param>
/// <param name="Issue">
/// Most recent unresolved delivery issue for this reading, if present.
/// </param>
public sealed record ReviewSignal(string Title, MetricKey Metric, int Version, DateOnly From, DateOnly To,
    DateOnly? AlertSince, QualityIssueId? Issue)
{
    /// <summary>
    /// Whether a current alert overlaps this reading.
    /// </summary>
    public bool HasAlerts => AlertSince.HasValue;

    /// <summary>
    /// Whether there is an overlapping unresolved delivery issue.
    /// </summary>
    public bool HasIssues => Issue != null;
}

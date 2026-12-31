namespace MetricHarbor.Models;

/// <summary>
/// Describes how to interpret a reading without consulting a potentially changed dashboard.
/// </summary>
/// <param name="Analysis">
/// Time transform, reporting calendar and trend settings, including an explicit unmodified analysis.
/// </param>
/// <param name="GroupBy">
/// Dimension used for grouped points, absent for ungrouped readings.
/// </param>
/// <param name="ComparePrevious">
/// Whether an unshifted preceding period was requested.
/// </param>
/// <param name="WholeMonths">
/// Whether the period was expanded to whole months.
/// </param>
/// <param name="Aggregation">
/// Pinned metric aggregation, unknown when reconstructing older captures from a publication.
/// </param>
public sealed record ReportCalculation(TimeAnalysis Analysis, FieldKey? GroupBy, bool ComparePrevious,
    bool WholeMonths, string? Aggregation)
{
    /// <summary>
    /// Freezes the settings that produced a published reading.
    /// </summary>
    /// <param name="widget">
    /// Widget at the captured revision.
    /// </param>
    /// <param name="aggregation">
    /// Operation on the pinned metric version when available.
    /// </param>
    /// <returns>
    /// Immutable calculation metadata including the default calendar.
    /// </returns>
    public static ReportCalculation From(Widget widget, string? aggregation) =>
        new(widget.Analysis ?? new(), widget.GroupBy, widget.ComparePrevious,
            widget.WholeMonths, aggregation);
}

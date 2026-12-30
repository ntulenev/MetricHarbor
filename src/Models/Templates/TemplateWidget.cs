using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// A reusable widget that contains no source IDs or filter values.
/// </summary>
/// <param name="Metric">
/// Index into the template metric requirements.
/// </param>
/// <param name="Type">
/// Presentation type.
/// </param>
/// <param name="Title">
/// Published widget heading.
/// </param>
/// <param name="Layout">
/// Position and size.
/// </param>
/// <param name="Interval">
/// Calendar bucket.
/// </param>
/// <param name="GroupBy">
/// Required grouping field.
/// </param>
/// <param name="Filter">
/// Linked filter field.
/// </param>
/// <param name="Local">
/// Field requiring a replacement local restriction.
/// </param>
/// <param name="From">
/// Optional fixed start.
/// </param>
/// <param name="To">
/// Optional exclusive end.
/// </param>
/// <param name="Color">
/// Series color.
/// </param>
/// <param name="ShowGoal">
/// Include the destination target.
/// </param>
/// <param name="ComparePrevious">
/// Include the previous period.
/// </param>
/// <param name="Ranking">
/// Optional ranking settings.
/// </param>
/// <param name="DetailPage">
/// Internal destination page index.
/// </param>
/// <param name="External">
/// Whether an external detail page must be chosen in the destination.
/// </param>
/// <param name="RightMetric">
/// Slot for the second metric of a dual-axis chart.
/// </param>
/// <param name="Tab">
/// Label in the shared panel.
/// </param>
/// <param name="Filters">
/// Additional dimension keys.
/// </param>
/// <param name="Featured">
/// Highlight this reading.
/// </param>
/// <param name="Caption">
/// Optional reading caption.
/// </param>
/// <param name="Record">
/// Ordinal of a record table in this design.
/// </param>
/// <param name="Columns">
/// Ordered headers for a structured group label on a record table.
/// </param>
/// <param name="WholeMonths">
/// Include complete overlapping calendar months for observations reported by month.
/// </param>
/// <param name="Analysis">
/// Optional time analysis and working calendar.
/// </param>
/// <param name="EmptyDisplay">
/// Optional compact or guided presentation for missing measurements.
/// </param>
public sealed record TemplateWidget(int Metric, string Type, string Title, Layout Layout, string Interval,
    FieldKey? GroupBy, FieldKey? Filter, FieldKey? Local, DateOnly? From, DateOnly? To, string? Color,
    bool ShowGoal, bool ComparePrevious, TableRanking? Ranking, int? DetailPage, bool External,
    int? RightMetric = null, string? Tab = null, ImmutableArray<FieldKey>? Filters = null,
    bool Featured = false, string? Caption = null, int? Record = null,
    ImmutableArray<string>? Columns = null, bool WholeMonths = false, TimeAnalysis? Analysis = null,
    string? EmptyDisplay = null);

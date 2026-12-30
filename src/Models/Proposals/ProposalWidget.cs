using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// A request for one published metric pin and a supported visualization.
/// </summary>
/// <param name="Key">
/// Published metric code.
/// </param>
/// <param name="Version">
/// Explicit approved metric version.
/// </param>
/// <param name="Title">
/// Display label.
/// </param>
/// <param name="Interval">
/// Time bucket or total.
/// </param>
/// <param name="Type">
/// Requested visualization or auto.
/// </param>
/// <param name="GroupBy">
/// Optional grouping dimension.
/// </param>
/// <param name="Filter">
/// Optional interactive dimension, without a selected value.
/// </param>
/// <param name="Calculation">
/// Expected aggregation on the chosen version.
/// </param>
/// <param name="Layout">
/// Optional explicit grid rectangle.
/// </param>
/// <param name="ShowGoal">
/// Display the existing metric goal.
/// </param>
/// <param name="ComparePrevious">
/// Compare a KPI to the previous period.
/// </param>
/// <param name="Annotations">
/// Optional member-only chart explanations.
/// </param>
/// <param name="RightAxis">
/// Optional versioned second measure on a dual-axis chart.
/// </param>
public sealed record ProposalWidget(MetricKey Key, int Version, string Title, string Interval,
    string Type, FieldKey? GroupBy, FieldKey? Filter, string? Calculation, Layout? Layout, bool ShowGoal,
    bool ComparePrevious, ImmutableArray<ChartAnnotation>? Annotations = null, ProposalAxis? RightAxis = null)
{
    /// <summary>
    /// Resolves the requested chart from the time bucket and grouping.
    /// </summary>
    /// <returns>
    /// A supported designer widget kind.
    /// </returns>
    public string ResolveType() => Type == "auto"
        ? Interval != "total" ? "line" : GroupBy == null ? "kpi" : "bar"
        : Type;

    /// <summary>
    /// Binds a chart to its authorized immutable metric definition.
    /// </summary>
    /// <param name="metric">
    /// Metric returned by the restricted catalog.
    /// </param>
    /// <param name="position">
    /// Validated or generated grid position.
    /// </param>
    /// <param name="rightAxis">
    /// Authorized secondary binding for dual-axis charts.
    /// </param>
    /// <returns>
    /// A widget with fresh identity and no private filter values.
    /// </returns>
    public Widget Bind(MetricDefinition metric, Layout position, AxisBinding? rightAxis = null)
    {
        if (Key != metric.Key || Version != metric.Version || metric.Schema.Archived)
            throw new Rejection("unknown_metric");
        if (Calculation != null && metric.Aggregation != Calculation)
            throw new Rejection("incompatible_aggregation");
        var field = Filter == null ? null : metric.Schema.Fields.SingleOrDefault(f =>
            f.Key == Filter && metric.Dimensions.Contains(f.Key))?.Id ??
            throw new Rejection("invalid_dimension");
        return new(new(Guid.NewGuid()), ResolveType(), Label.Require(Title), metric.Id, Version,
            position, Interval, GroupBy, field, ShowGoal: ShowGoal, ComparePrevious: ComparePrevious,
            Annotations: Annotations, RightAxis: rightAxis);
    }
}

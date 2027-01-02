using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Version-pinned presentation and optional filter bindings.
/// </summary>
/// <param name="Id">
/// Widget identity.
/// </param>
/// <param name="Type">
/// Chart kind.
/// </param>
/// <param name="Title">
/// Title.
/// </param>
/// <param name="MetricId">
/// Metric reference.
/// </param>
/// <param name="MetricVersion">
/// Pinned version.
/// </param>
/// <param name="Layout">
/// Grid position.
/// </param>
/// <param name="Interval">
/// Time bucket.
/// </param>
/// <param name="GroupBy">
/// Grouping field.
/// </param>
/// <param name="FilterField">
/// Linked dashboard filter.
/// </param>
/// <param name="LocalField">
/// Local constraint field.
/// </param>
/// <param name="LocalValue">
/// Local constraint value.
/// </param>
/// <param name="From">
/// Fixed start.
/// </param>
/// <param name="To">
/// Exclusive end.
/// </param>
/// <param name="Color">
/// Series color.
/// </param>
/// <param name="ShowGoal">
/// Whether the pinned target is visible on the widget.
/// </param>
/// <param name="ComparePrevious">
/// Include the previous period for an ungrouped KPI total.
/// </param>
/// <param name="Detail">
/// Optional published destination for a selected calendar bucket or total.
/// </param>
/// <param name="Ranking">
/// Optional ranked view of a grouped total.
/// </param>
/// <param name="Annotations">
/// Optional events on dated line and bar charts.
/// </param>
/// <param name="RightAxis">
/// Optional second metric for two synchronized line series.
/// </param>
/// <param name="Tab">
/// Optional unique label within the section chart panel.
/// </param>
/// <param name="Filters">
/// Additional dimension identities linked to the page controls.
/// </param>
/// <param name="Featured">
/// Emphasize the primary reading.
/// </param>
/// <param name="Caption">
/// Optional public explanation for the reading.
/// </param>
/// <param name="Record">
/// Same-page table to inspect in a dialog from a reading.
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
public sealed record Widget(WidgetId Id, string Type, string Title, MetricId MetricId, int MetricVersion,
    Layout Layout, string Interval, FieldKey? GroupBy = null, FieldId? FilterField = null,
    FieldId? LocalField = null, string? LocalValue = null, DateOnly? From = null, DateOnly? To = null,
    string? Color = null, bool ShowGoal = false, bool ComparePrevious = false, DetailLink? Detail = null,
    TableRanking? Ranking = null, ImmutableArray<ChartAnnotation>? Annotations = null,
    AxisBinding? RightAxis = null, string? Tab = null, ImmutableArray<FieldId>? Filters = null,
    bool Featured = false, string? Caption = null, WidgetId? Record = null,
    ImmutableArray<string>? Columns = null, bool WholeMonths = false, TimeAnalysis? Analysis = null,
    string? EmptyDisplay = null)
{
    /// <summary>
    /// Checks incoming filters against the complete visible page or the requested widget before paging.
    /// </summary>
    /// <param name="query">
    /// Calendar selection and requested filters.
    /// </param>
    /// <param name="widgets">
    /// Readings whose links define the filter scope.
    /// </param>
    /// <param name="metrics">
    /// Pinned definitions for those readings.
    /// </param>
    public static void ValidateFilters(MetricQuery query, IEnumerable<Widget> widgets,
        IReadOnlyCollection<MetricDefinition> metrics)
    {
        var supplied = query.Filters.Keys.Concat(query.AnyOf?.Keys ?? []).ToHashSet(StringComparer.Ordinal);
        if (supplied.Count == 0)
            return;
        var allowed = new HashSet<string>(StringComparer.Ordinal);
        foreach (var widget in widgets)
        {
            var metric = metrics.Single(m => m.Id == widget.MetricId && m.Version == widget.MetricVersion);
            foreach (var field in widget.LinkedFields())
            {
                var key = metric.Schema.Fields.SingleOrDefault(f => f.Id == field)?.Key.Value
                    ?? throw new Rejection("invalid_dimension");
                var id = field.ToString();
                if (supplied.Contains(id) && supplied.Contains(key))
                    throw new Rejection("invalid_dimension");
                allowed.Add(key);
                allowed.Add(id);
            }
        }
        if (!supplied.IsSubsetOf(allowed))
            throw new Rejection("invalid_dimension");
    }

    /// <summary>
    /// Enumerates the original filter and the remaining linked dimensions.
    /// </summary>
    /// <returns>
    /// Selected field identities in configuration order.
    /// </returns>
    public IEnumerable<FieldId> LinkedFields()
    {
        if (FilterField != null)
            yield return FilterField;
        foreach (var field in Filters ?? [])
            yield return field;
    }

    /// <summary>
    /// Expands both axes in the same order used for paging, publication and authorization.
    /// </summary>
    /// <returns>
    /// The primary reading followed by the optional right axis.
    /// </returns>
    public IEnumerable<Widget> Readings()
    {
        yield return this;
        if (RightAxis is { } axis)
            yield return this with
            {
                Id = axis.Id,
                MetricId = axis.MetricId,
                MetricVersion = axis.MetricVersion,
                Type = "line",
                Annotations = null,
                RightAxis = null
            };
    }

    /// <summary>
    /// Checks the right axis against the primary definition and the project catalog.
    /// </summary>
    /// <param name="left">
    /// Primary metric.
    /// </param>
    /// <param name="catalog">
    /// Versioned project definitions.
    /// </param>
    public void RequireAxes(MetricDefinition left,
        IReadOnlyDictionary<(MetricId, int), MetricDefinition> catalog)
    {
        if (RightAxis is not { } axis)
            return;
        if (!catalog.TryGetValue((axis.MetricId, axis.MetricVersion), out var right))
            throw new Rejection("unknown_metric");
        if (left.Id == right.Id || left.Schema.TimeZone != right.Schema.TimeZone ||
            string.Equals(left.Unit, right.Unit, StringComparison.OrdinalIgnoreCase))
            throw new Rejection("invalid_widget");
    }

    /// <summary>
    /// Intersects linked and local filters without weakening either restriction.
    /// </summary>
    /// <param name="metric">
    /// Pinned definition.
    /// </param>
    /// <param name="query">
    /// Dashboard filters.
    /// </param>
    /// <returns>
    /// Effective query.
    /// </returns>
    public MetricQuery Bind(MetricDefinition metric, MetricQuery query)
    {
        if (metric.Id != MetricId || metric.Version != MetricVersion)
            throw new Rejection("unknown_metric");
        if (ComparePrevious && (Type != "kpi" || Interval != "total" || GroupBy != null))
            throw new Rejection("invalid_widget");
        if (Type is "stackedBar" or "heatmap" && (Interval == "total" || GroupBy == null || ShowGoal))
            throw new Rejection("invalid_widget");
        if (Type == "stackedBar" && !metric.IsAdditive())
            throw new Rejection("incompatible_aggregation");
        if (Type == "ring" && (Interval != "total" || GroupBy == null) ||
            Type == "shareBar" && (GroupBy == null || Interval == "total") ||
            Type == "availability" && (Interval == "total" || GroupBy != null || metric.Unit != "%") ||
            Type == "labelBar" && (Interval == "total" || GroupBy != null) ||
            Type == "quarterBar" && (Interval != "month" || Detail != null || Record != null) ||
            ShowGoal && Type is "ring" or "shareBar" or "availability" or "labelBar" or "quarterBar")
            throw new Rejection("invalid_widget");
        if (Type is "quarterBar" or "ring" && !metric.IsAdditive() ||
            Type == "shareBar" && !metric.IsAdditive() &&
            metric.Aggregation is not (MetricDefinition.RATIO or MetricDefinition.PERCENT_OF_TOTAL))
            throw new Rejection("incompatible_aggregation");
        Analysis?.Validate(this, metric);
        Ranking?.Validate(this);
        if (Detail != null && (Detail.Dashboard == null || Detail.Page == null || Interval == "hour"))
            throw new Rejection("invalid_widget");
        if (ShowGoal && metric.Goal == null)
            throw new Rejection("invalid_goal");
        string Key(FieldId id)
        {
            return metric.Schema.Fields.SingleOrDefault(f => f.Id == id &&
                metric.Dimensions.Contains(f.Key))?.Key.Value ?? throw new Rejection("invalid_dimension");
        }

        var filters = query.Filters.Clear();
        var empty = false;
        ImmutableDictionary<string, ImmutableArray<string>>? choices = null;
        var seen = new HashSet<FieldId>();
        foreach (var field in LinkedFields())
        {
            if (field == null || !seen.Add(field))
                throw new Rejection("invalid_dimension");
            var key = Key(field);
            var id = field.ToString();
            if (query.Filters.TryGetValue(id, out var selected) ||
                query.Filters.TryGetValue(key, out selected))
                filters = filters.Add(key, selected);
            if (query.AnyOf != null && (query.AnyOf.TryGetValue(id, out var values) ||
                query.AnyOf.TryGetValue(key, out values)))
                choices = (choices ?? query.AnyOf.Clear()).Add(key, values);
        }
        var pageChoices = choices;
        if (choices != null)
            metric.Check(query with
            {
                GroupBy = null,
                Filters = filters,
                AnyOf = choices
            });
        var page = filters;
        var local = filters.Clear();
        if (LocalField != null)
        {
            var key = Key(LocalField);
            if (LocalValue == null)
                throw new Rejection("invalid_dimension");
            empty = filters.TryGetValue(key, out var existing) && existing != LocalValue;
            if (choices != null && choices.TryGetValue(key, out var values))
            {
                empty = !values.Contains(LocalValue);
                choices = choices.Count == 1 ? null : choices.Remove(key);
            }
            local = local.Add(key, LocalValue);
            filters = filters.SetItem(key, LocalValue);
        }
        if (query.To <= query.From)
            throw new Rejection("invalid_period");
        var from = From ?? query.From;
        var to = To ?? query.To;
        if (WholeMonths)
        {
            if (Interval is not ("month" or "total") ||
                From.HasValue && (from.Day != 1 || to.Day != 1))
                throw new Rejection("invalid_widget");
            if (to <= from)
                throw new Rejection("invalid_period");
            from = from.AddDays(1 - from.Day);
            // The all-dates catalog validation range has no following month.
            if (to.Day != 1 && to != DateOnly.MaxValue)
            {
                if (to.Year == DateOnly.MaxValue.Year && to.Month == DateOnly.MaxValue.Month)
                    throw new Rejection("invalid_period");
                to = to.AddDays(1 - to.Day).AddMonths(1);
            }
        }
        var result = new MetricQuery(from, to, Interval, GroupBy,
            filters, empty, page, local, choices, pageChoices, Analysis?.Weekdays, Analysis?.Holidays);
        metric.Check(result);
        return result;
    }

    /// <summary>
    /// Rejects links that could broaden or override the selected point when reading records.
    /// </summary>
    /// <param name="table">
    /// Record widget on the same page.
    /// </param>
    /// <param name="metric">
    /// Version used by the source chart.
    /// </param>
    /// <param name="records">
    /// Version used by the target table.
    /// </param>
    public void RequireRecordTable(Widget table, MetricDefinition metric, MetricDefinition records)
    {
        if (table.From != null || table.Analysis != null ||
            metric.Schema.TimeZone != records.Schema.TimeZone ||
            table.WholeMonths && !WholeMonths ||
            table.LocalField != null && (table.LocalField != LocalField || table.LocalValue != LocalValue))
            throw new Rejection("invalid_widget");
        var accepted = table.LinkedFields().ToHashSet();
        if (LinkedFields().Any(field => !accepted.Contains(field)) ||
            LocalField != null && LocalField != table.LocalField && !accepted.Contains(LocalField) ||
            GroupBy != null && !metric.Schema.Fields.Any(f => f.Key == GroupBy && accepted.Contains(f.Id)))
            throw new Rejection("invalid_dimension");
    }
}

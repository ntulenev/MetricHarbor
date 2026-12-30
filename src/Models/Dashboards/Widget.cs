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
public sealed record Widget(WidgetId Id, string Type, string Title, MetricId MetricId, int MetricVersion,
    Layout Layout, string Interval, FieldKey? GroupBy = null, FieldId? FilterField = null,
    FieldId? LocalField = null, string? LocalValue = null, DateOnly? From = null, DateOnly? To = null,
    string? Color = null, bool ShowGoal = false, bool ComparePrevious = false, DetailLink? Detail = null)
{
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
        if (FilterField != null && (query.Filters.TryGetValue(FilterField.ToString(), out var selected) ||
            query.Filters.TryGetValue(Key(FilterField), out selected)))
            filters = filters.Add(Key(FilterField), selected);
        var page = filters;
        var local = filters.Clear();
        if (LocalField != null)
        {
            var key = Key(LocalField);
            if (LocalValue == null)
                throw new Rejection("invalid_dimension");
            empty = filters.TryGetValue(key, out var existing) && existing != LocalValue;
            local = local.Add(key, LocalValue);
            filters = filters.SetItem(key, LocalValue);
        }
        var result = new MetricQuery(From ?? query.From, To ?? query.To, Interval, GroupBy,
            filters, empty, page, local);
        metric.Check(result);
        return result;
    }
}

namespace MetricHarbor.Models;

/// <summary>
/// Groups sibling widgets in publication order into a single switchable chart.
/// </summary>
/// <param name="Title">
/// Shared chart title.
/// </param>
/// <param name="DefaultTab">
/// Initially selected unique label.
/// </param>
/// <param name="Help">
/// Optional short reading instructions.
/// </param>
/// <param name="Mode">
/// Combine grouped readings into columns, grouped bars or stacks instead of individual tabs.
/// </param>
/// <param name="Totals">
/// Show sums below the matrix when values are additive across its rows.
/// </param>
public sealed record ChartPanel(string Title, string DefaultTab, string? Help = null, string? Mode = null,
    bool Totals = false)
{
    /// <summary>
    /// Ensures a flat set of labeled charts with exactly one default.
    /// </summary>
    /// <param name="widgets">
    /// Widgets in this grid.
    /// </param>
    public void Validate(IEnumerable<Widget> widgets)
    {
        Label.Require(Title);
        if (Help != null)
            Label.Require(Help);
        var tabs = widgets.Where(w => w.Tab != null).ToList();
        var labels = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (Totals && Mode != "matrix" || Mode is not (null or "matrix" or "grouped" or "stack") ||
            Mode != null && tabs.Any(w => w.Interval != tabs[0].Interval ||
                (w.Interval == "total") != (w.GroupBy != null) ||
                w.From != tabs[0].From || w.To != tabs[0].To || w.ShowGoal || w.Detail != null ||
                w.Record != null || w.Type != "bar"))
            throw new Rejection("invalid_section");
        if (tabs.Count < MINIMUM_TABS || !tabs.Any(w => w.Tab == DefaultTab) ||
            tabs.Any(w => w.Type is "table" or "kpi" || !labels.Add(Label.Require(w.Tab))))
            throw new Rejection("invalid_section");
    }

    private const int MINIMUM_TABS = 2;
}

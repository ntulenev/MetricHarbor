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
public sealed record ChartPanel(string Title, string DefaultTab, string? Help = null)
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
        if (tabs.Count < MINIMUM_TABS || !tabs.Any(w => w.Tab == DefaultTab) ||
            tabs.Any(w => w.Type is "table" or "kpi" || !labels.Add(Label.Require(w.Tab))))
            throw new Rejection("invalid_section");
    }

    private const int MINIMUM_TABS = 2;
}

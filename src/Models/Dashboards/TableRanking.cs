namespace MetricHarbor.Models;

/// <summary>
/// Initial ordering and visible row count for a grouped total.
/// </summary>
/// <param name="Sort">
/// Value or absolute change and direction.
/// </param>
/// <param name="Limit">
/// Number of groups initially displayed.
/// </param>
/// <param name="Highlight">
/// Emphasize increases and decreases in addition to signed text.
/// </param>
public sealed record TableRanking(string Sort, int Limit, bool Highlight = false)
{
    /// <summary>
    /// Checks the ranking settings against the widget's pinned grouping.
    /// </summary>
    /// <param name="widget">
    /// Widget requesting the ranking.
    /// </param>
    public void Validate(Widget widget)
    {
        const int MAX_ROWS = 100;
        if (widget.Type != "table" || widget.Interval != "total" || widget.GroupBy == null ||
            Limit is < 1 or > MAX_ROWS || Sort is not ("valueDesc" or "valueAsc" or "changeDesc" or
                "changeAsc"))
            throw new Rejection("invalid_widget");
    }
}

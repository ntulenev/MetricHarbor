using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// One named page in a proposed dashboard.
/// </summary>
/// <param name="Name">
/// Page label.
/// </param>
/// <param name="Section">
/// Heading for the page's widgets.
/// </param>
/// <param name="Widgets">
/// Proposed widgets in reading order.
/// </param>
/// <param name="Blocks">
/// Optional member-only content without outbound links.
/// </param>
/// <param name="Tables">
/// Initial record visibility.
/// </param>
/// <param name="Compact">
/// Use the compact presentation.
/// </param>
/// <param name="Subtitle">
/// Optional report introduction.
/// </param>
/// <param name="Visibility">
/// Optional section disclosure.
/// </param>
/// <param name="Panel">
/// Optional grouping instructions.
/// </param>
/// <param name="Year">
/// Optional planning year.
/// </param>
/// <param name="SyncFilters">
/// Offer one control for compatible linked dimensions with matching keys on this page.
/// </param>
public sealed record ProposalPage(string Name, string Section, ImmutableArray<ProposalWidget> Widgets,
    ImmutableArray<DashboardBlock>? Blocks = null, string? Tables = null, bool Compact = false,
    string? Subtitle = null, string? Visibility = null, ChartPanel? Panel = null, int? Year = null,
    bool SyncFilters = false)
{
    /// <summary>
    /// Packs automatic tiles left to right, reserving explicit rectangles before placement.
    /// </summary>
    /// <returns>
    /// Grid rectangles in widget order.
    /// </returns>
    public ImmutableArray<Layout> Arrange()
    {
        var occupied = new List<Layout>();
        foreach (var widget in Widgets)
        {
            if (widget.Layout is not { } box)
                continue;
            box.Validate();
            box.RequireReadable(widget.ResolveType());
            if (occupied.Any(box.Overlaps))
                throw new Rejection("overlap");
            occupied.Add(box);
        }
        var result = ImmutableArray.CreateBuilder<Layout>();
        foreach (var widget in Widgets)
        {
            if (widget.Layout is { } placed)
            {
                result.Add(placed);
                continue;
            }
            var (width, height) = widget.ResolveType() switch
            {
                "kpi" => (TILE_WIDTH, TILE_HEIGHT),
                "table" => (COLUMNS, TABLE_HEIGHT),
                _ => (COLUMNS / CHARTS_PER_ROW, CHART_HEIGHT)
            };
            var box = Available(width, height, occupied);
            result.Add(box);
            occupied.Add(box);
        }
        return result.ToImmutable();
    }

    private static Layout Available(int width, int height, List<Layout> occupied)
    {
        foreach (var y in occupied.Select(r => r.Y + r.Height).Append(0).Distinct().Order())
        {
            for (var x = 0; x <= COLUMNS - width; x++)
            {
                var box = new Layout(x, y, width, height);
                if (!occupied.Any(box.Overlaps))
                    return box;
            }
        }
        throw new Rejection("outside_grid");
    }

    private const int CHARTS_PER_ROW = 2;
    private const int COLUMNS = 12;
    private const int TILE_WIDTH = 4;
    private const int TILE_HEIGHT = 3;
    private const int CHART_HEIGHT = 6;
    private const int TABLE_HEIGHT = 7;
}

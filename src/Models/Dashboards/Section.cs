using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Independent grid within a page.
/// </summary>
/// <param name="Id">
/// Section identity.
/// </param>
/// <param name="Name">
/// Heading.
/// </param>
/// <param name="Widgets">
/// Ordered widget placements.
/// </param>
/// <param name="Blocks">
/// Optional descriptions and explanatory widgets around the grid.
/// </param>
/// <param name="Visibility">
/// Optional record toggle or independent disclosure for this section.
/// </param>
/// <param name="Panel">
/// Optional tabbed chart shared by the labeled widgets in this grid.
/// </param>
/// <param name="Year">
/// Optional planning year for a section containing fixed-date charts.
/// </param>
public sealed record Section(SectionId Id, string Name, ImmutableArray<Widget> Widgets,
    ImmutableArray<DashboardBlock>? Blocks = null, string? Visibility = null, ChartPanel? Panel = null,
    int? Year = null)
{
    /// <summary>
    /// Checks the ordered section context independently of grid placement.
    /// </summary>
    public void RequireContent()
    {
        if (Year.HasValue && (Year < DateOnly.MinValue.Year || Year > DateOnly.MaxValue.Year))
            throw new Rejection("invalid_section");
        Panel?.Validate(Widgets);
        if (Panel == null && Widgets.Any(w => w.Tab != null))
            throw new Rejection("invalid_section");
        if (Visibility is not (null or "records" or "collapsed"))
            throw new Rejection("invalid_section");
        if (Blocks is not { } blocks)
            return;
        if (blocks.IsDefault || blocks.Length > BLOCK_LIMIT || blocks.Any(b => b == null) ||
            blocks.Count(b => b.Kind == "description") > 1)
            throw new Rejection("invalid_section");
        foreach (var block in blocks)
            block.Validate();
    }

    private const int BLOCK_LIMIT = 12;
}

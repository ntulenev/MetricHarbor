using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Visible explanations for one published dashboard revision.
/// </summary>
/// <param name="Id">
/// Published dashboard.
/// </param>
/// <param name="Revision">
/// Published revision.
/// </param>
/// <param name="Sections">
/// Sections that have visible explanations.
/// </param>
public sealed record DashboardContext(DashboardId Id, long Revision,
    ImmutableArray<SectionContext> Sections)
{
    /// <summary>
    /// Builds a context response after applying viewer scope and matching the requested publication.
    /// </summary>
    /// <param name="board">
    /// Authorized publication.
    /// </param>
    /// <param name="publication">
    /// Expected published revision.
    /// </param>
    /// <returns>
    /// Visible section text and events.
    /// </returns>
    public static DashboardContext Read(Dashboard board, long publication)
    {
        if (board.PublishedAt == null)
            throw new Rejection("not_found");
        Models.Revision.Check(publication, board.Revision);
        var sections = board.Design.Pages.SelectMany(p => p.Sections.Select(s =>
            new SectionContext(p.Id, s.Id, s.Name, s.Blocks ?? [],
                [.. s.Widgets.Where(w => w.Annotations is { Length: > 0 }).Select(w =>
                    new WidgetEvents(w.Id, w.Title, w.Annotations!.Value))])));
        return new(board.Id, board.Revision,
            [.. sections.Where(s => !s.Blocks.IsEmpty || !s.Widgets.IsEmpty)]);
    }
}

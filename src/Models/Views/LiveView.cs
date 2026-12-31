namespace MetricHarbor.Models;

/// <summary>
/// Current presentation preferences for a published page, without stored observations.
/// </summary>
/// <param name="Id">
/// Stable identifier used in links.
/// </param>
/// <param name="Dashboard">
/// Target dashboard.
/// </param>
/// <param name="Page">
/// Page containing the linked widgets.
/// </param>
/// <param name="Name">
/// Reader-facing name.
/// </param>
/// <param name="Team">
/// Whether all current project members may open this selection.
/// </param>
/// <param name="Default">
/// Whether this is the owner's personal starting selection on the page.
/// </param>
/// <param name="Revision">
/// Optimistic concurrency token for view changes.
/// </param>
/// <param name="Publication">
/// Dashboard revision reviewed when saving the view.
/// </param>
/// <param name="Selection">
/// Date policy and exact field selections.
/// </param>
public sealed record LiveView(ViewId Id, DashboardId Dashboard, PageId Page, string Name, bool Team,
    bool Default, long Revision, long Publication, ViewSelection Selection)
{
    /// <summary>
    /// Checks the independent team or personal allowance before adding a view.
    /// </summary>
    /// <param name="visible">
    /// All team and current account selections on the target dashboard.
    /// </param>
    /// <param name="team">
    /// Whether the new selection is shared with the project.
    /// </param>
    public static void RequireCapacity(IReadOnlyCollection<LiveView> visible, bool team)
    {
        if (visible.Count(view => view.Team == team) >= MAX_VIEWS)
            throw new Rejection("too_large");
    }

    /// <summary>
    /// Verifies the saved publication and every linked choice before loading the view.
    /// </summary>
    /// <param name="board">
    /// Current dashboard publication in the authorized project.
    /// </param>
    /// <param name="metrics">
    /// Metric definitions pinned to this publication.
    /// </param>
    public void RequireCurrent(Dashboard board, IReadOnlyList<MetricDefinition> metrics)
    {
        if (board.Id != Dashboard || board.PublishedAt == null)
            throw new Rejection("not_found");
        Models.Revision.Check(Publication, board.Revision);
        if (Id == null || Page == null || Selection == null || Revision < 1 ||
            Name != Label.Require(Name) || Team && Default)
            throw new Rejection("invalid_request");
        Selection.Validate();
        var page = board.Design.Pages.SingleOrDefault(p => p.Id == Page) ??
            throw new Rejection("invalid_page");
        if (Selection.Filters.IsEmpty)
            return;
        var widgets = page.Sections.SelectMany(s => s.Widgets).ToArray();
        foreach (var filter in Selection.Filters)
        {
            var linked = widgets.Where(w => w.LinkedFields().Contains(filter.Field)).ToArray();
            if (linked.Length == 0)
                throw new Rejection("invalid_dimension");
            foreach (var widget in linked)
            {
                var metric = metrics.SingleOrDefault(m => m.Id == widget.MetricId &&
                    m.Version == widget.MetricVersion && m.Schema.ProjectId == board.ProjectId);
                var field = metric?.Schema.Fields.SingleOrDefault(f => f.Id == filter.Field);
                if (field == null || !metric!.Dimensions.Contains(field.Key) ||
                    filter.Values.Any(v => field.Canonical(v) != v || !field.Allows(v)))
                    throw new Rejection("invalid_dimension");
            }
        }
    }

    private const int MAX_VIEWS = 50;
}

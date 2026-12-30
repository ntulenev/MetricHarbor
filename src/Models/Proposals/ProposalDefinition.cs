using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Versioned assistant input for a new dashboard, without permissions or observations.
/// </summary>
/// <param name="Format">
/// Proposal document version.
/// </param>
/// <param name="Name">
/// New dashboard title.
/// </param>
/// <param name="Pages">
/// Ordered pages with the first as the start page.
/// </param>
/// <param name="From">
/// Optional inclusive start date.
/// </param>
/// <param name="To">
/// Optional exclusive end date.
/// </param>
public sealed record ProposalDefinition(int Format, string Name, ImmutableArray<ProposalPage> Pages,
    DateOnly? From, DateOnly? To)
{
    /// <summary>
    /// Bounds work before performing any catalog lookup.
    /// </summary>
    /// <returns>
    /// All proposed widgets in reading order.
    /// </returns>
    public ImmutableArray<ProposalWidget> Requirements()
    {
        if (Format != CURRENT_FORMAT || Pages.IsDefaultOrEmpty || Pages.Length > PAGE_LIMIT ||
            Pages.Any(p => p == null || p.Widgets.IsDefaultOrEmpty || p.Widgets.Length > WIDGET_LIMIT) ||
            Pages.Sum(p => p.Widgets.Length) > WIDGET_LIMIT)
            throw new Rejection("invalid_dashboard");
        if (From.HasValue != To.HasValue || From is { } first && To is { } last &&
            (first >= last || first.Year <= 1 || last.DayNumber - first.DayNumber > MAX_DAYS))
            throw new Rejection("invalid_period");
        Label.Require(Name);
        var widgets = Pages.SelectMany(p => p.Widgets).ToImmutableArray();
        if (widgets.Any(w => w == null || w.Key == null || w.Version < 1 ||
            (w.Type == "dualAxis") != (w.RightAxis != null) ||
            w.RightAxis is { } axis && (axis.Key == null || axis.Version < 1)))
            throw new Rejection("invalid_widget");
        if (Pages.Any(p => p.Blocks?.Any(b => b == null || b.Public || b.Dashboard != null ||
            b.Documentation != null) == true) ||
            widgets.Any(w => w.Annotations?.Any(e => e == null || e.Public) == true))
            throw new Rejection("invalid_request");
        return widgets;
    }

    /// <summary>
    /// Builds a private candidate and runs the normal designer binding and layout checks.
    /// </summary>
    /// <param name="project">
    /// Destination project.
    /// </param>
    /// <param name="approved">
    /// Approved published metric pins in this grant.
    /// </param>
    /// <returns>
    /// A candidate with fresh identifiers that has not been persisted as a dashboard.
    /// </returns>
    public Dashboard Build(ProjectId project, IReadOnlyList<MetricDefinition> approved)
    {
        Requirements();
        var pins = approved.Where(m => m.Schema.ProjectId == project)
            .ToDictionary(m => (m.Key, m.Version));
        var pages = ImmutableArray.CreateBuilder<DashboardPage>();
        foreach (var page in Pages)
        {
            var boxes = page.Arrange();
            var ids = boxes.Select(_ => new WidgetId(Guid.NewGuid())).ToArray();
            var widgets = page.Widgets.Select((w, index) =>
            {
                if (!pins.TryGetValue((w.Key, w.Version), out var metric))
                    throw new Rejection("unknown_metric", index + 1, w.Key.Value);
                AxisBinding? binding = null;
                if (w.RightAxis is { } axis)
                {
                    if (!pins.TryGetValue((axis.Key, axis.Version), out var second) || second.Schema.Archived)
                        throw new Rejection("unknown_metric", index + 1, axis.Key.Value);
                    binding = new(new(Guid.NewGuid()), second.Id, second.Version);
                }
                if (w.Record is int target && (target < 0 || target >= ids.Length))
                    throw new Rejection("invalid_widget");
                return w.Bind(metric, boxes[index], binding) with
                {
                    Id = ids[index],
                    Record = w.Record is int n ? ids[n] : null
                };
            });
            pages.Add(new(new(Guid.NewGuid()), Label.Require(page.Name),
                [new(new(Guid.NewGuid()), Label.Require(page.Section), [.. widgets], page.Blocks,
                    page.Visibility, page.Panel, page.Year)], page.Tables, page.Compact, page.Subtitle,
                page.SyncFilters));
        }
        var design = new Design(Label.Require(Name), pages.ToImmutable(), pages[0].Id, From, To);
        var draft = new Dashboard(project, new(Guid.NewGuid()), 1, design, null);
        draft.RequireBindings(approved, true);
        return draft;
    }

    private const int CURRENT_FORMAT = 1;
    private const int PAGE_LIMIT = 5;
    private const int WIDGET_LIMIT = 16;
    private const int MAX_DAYS = 731;
}

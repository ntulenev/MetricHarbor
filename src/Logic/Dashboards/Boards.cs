using System.Collections.Immutable;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Authorizes the designer and published dashboard views.
/// </summary>
public sealed class Boards : IBoards, IDraftPreview
{
    /// <summary>
    /// Connects the boards dependencies.
    /// </summary>
    /// <param name="work">
    /// Runs this use case and its audit event in one transaction.
    /// </param>
    /// <param name="access">
    /// Resolves the caller's current project permissions.
    /// </param>
    /// <param name="store">
    /// Persists draft and publication snapshots.
    /// </param>
    /// <param name="catalog">
    /// Resolves versioned metrics and evaluates their measurements.
    /// </param>
    /// <param name="registry">
    /// Loads project state and records authorized operations.
    /// </param>
    /// <param name="clock">
    /// Supplies UTC times for validity and freshness decisions.
    /// </param>
    /// <param name="reviews">
    /// Review approvals affected by changes to the project.
    /// </param>
    public Boards(IWork work, IAccess access, IBoardStore store, ICatalog catalog, IRegistry registry,
        IClock clock, IReviewGuard reviews)
    {
        _reviews = reviews;
        _work = work;
        _access = access;
        _store = store;
        _catalog = catalog;
        _registry = registry;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<TemplateReview> ReviewAsync(Actor actor, ProjectId project, TemplatePlan plan,
        long? audience, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await _access.EnterAsync(actor, project, audience.HasValue, false);
        scope.Demand("admin editor");
        plan.Validate();
        var revision = scope.Project.Revision;
        var shared = scope.Project.AnonymousViewer;
        var existing = await _store.AppliedAsync(project, plan.Template.Id);
        if (existing != null)
            return new TemplateReview(existing, [], true, revision, shared);
        if (audience.HasValue)
            Revision.Check(audience.Value, revision);
        var catalog = await _catalog.ResolveAsync(project, plan.Bindings);
        foreach (var metric in catalog)
            scope.Demand("admin editor", metric.Schema.Id);
        var draft = plan.Bind(project, catalog);
        await CheckLinksAsync(draft, catalog);
        var values = await PreviewAsync(draft, catalog);
        if (!audience.HasValue)
            return new TemplateReview(draft, values, false, revision, shared);

        await _store.SaveAsync(draft);
        await _registry.AuditAsync(project, scope.Actor, "dashboard.template", draft.Id.ToString(),
            "ok", scope.Channel);
        return new TemplateReview(draft, [], false, revision, shared);
    }, false, token);

    /// <inheritdoc/>
    public Task<DashboardTemplate> ExportAsync(Actor actor, ProjectId project, DashboardId id,
        long revision, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await _access.ReportAsync(actor, project);
        scope.Demand("admin editor");
        var board = (await _store.ListAsync(scope.ProjectId, true, id, allowed: scope.Allowed))
            .SingleOrDefault() ?? throw new Rejection("not_found");
        Revision.Check(revision, board.Revision);
        var catalog = await _catalog.PinnedAsync(scope.ProjectId, board.Readings());
        if (!scope.CanView(board, catalog))
            throw new Rejection("not_found");
        return DashboardTemplate.Capture(board, catalog);
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public async Task<PublishedName[]> NamesAsync(Actor actor, ProjectId project, int offset, int limit,
        CancellationToken token)
    {
        if (actor.Service || actor == Actor.Visitor)
        {
            var visible = await ListAsync(actor, project, false, token, offset: offset, limit: limit);
            return [.. visible.Select(board => new PublishedName(board.Id, board.Design.Name))];
        }
        return await _work.RunAsync(async () =>
        {
            var scope = await _access.ReportAsync(actor, project);
            scope.Demand("admin editor viewer");
            if (scope.Allowed != null)
                throw new Rejection("forbidden");
            return await _store.NamesAsync(scope.ProjectId, offset, limit);
        }, false, token, snapshot: true);
    }

    /// <inheritdoc/>
    public Task<Dashboard[]> ListAsync(
        Actor actor, ProjectId project, bool draft, CancellationToken token, DashboardId? dashboard = null,
        int offset = 0, int? limit = null)
    => _work.RunAsync(async () =>
    {
        var s = await _access.ReportAsync(actor, project);
        s.Demand(draft ? "admin editor" : "admin editor viewer");
        if (actor == Actor.Visitor)
        {
            var selected = s.Approvals.Where(a => dashboard == null || a.Dashboard == dashboard)
                .Skip(offset).Take(limit ?? int.MaxValue).Select(a => a.Dashboard);
            var approved = await _store.SelectedAsync(s.ProjectId, selected);
            return approved.Select(s.ForVisitor).ToArray();
        }
        var boards = await _store.ListAsync(s.ProjectId, !draft, dashboard, offset, limit, s.Allowed);
        if (actor.Service || actor.Channel == "demo")
            boards = boards.Select(b => b.ForExternalReaders(actor.Service)).ToArray();
        if (s.Allowed == null)
            return boards;
        var metrics = await _catalog.PinnedAsync(s.ProjectId, boards.SelectMany(b => b.Readings()));
        return boards.Where(b => s.CanView(b, metrics)).ToArray();
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public Task<Dashboard> SaveAsync(Actor actor, ProjectId project, DashboardId? id, Design? input,
        long expected, CancellationToken token, long? audience = null)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, true, false);
        s.Demand("admin editor");
        if (input == null && (s.Project.AnonymousViewer || audience.HasValue))
            Revision.Check(audience ?? throw new Rejection("missing_revision"), s.Project.Revision);
        Dashboard board;
        var hadContext = false;
        if (id == null)
        {
            if (input == null || input.Pages.Length != 0)
                throw new Rejection("invalid_request");
            board = new(project, new(Guid.NewGuid()), 1, input, null);
        }
        else
        {
            var old = (await _store.ListAsync(project, false, id)).SingleOrDefault(b => b.Id == id) ??
                throw new Rejection("not_found");
            Revision.Check(expected, old.Revision);
            hadContext = old.HasContext();
            if (input == null && audience == null &&
                (old.Template != null || hadContext || await _store.AdoptedAsync(project, old.Id)))
                throw new Rejection("missing_revision");
            var catalog = await DefinitionsAsync(old, input);
            var now = _clock.Now;
            board = old.Advance(expected, input, catalog, now);
            await CheckLinksAsync(board, catalog);
            if (input == null)
                await VerifyPublicationAsync(board, catalog, now);
        }
        await _store.SaveAsync(board);
        if (input == null)
        {
            await _store.RecordPublisherAsync(board, new(Guid.Parse(s.Actor)));
            await _reviews.InvalidateAsync(project, s.Actor, s.Channel);
        }
        if (hadContext || board.HasContext())
            await _registry.AuditAsync(project, s.Actor,
                input == null ? "dashboard.context.publish" : "dashboard.context.save",
                $"{board.Id}/revisions/{board.Revision}", "ok", s.Channel);
        await _registry.AuditAsync(project, s.Actor, input == null ? "dashboard.publish" : "dashboard.save",
            board.Id.ToString(), "ok", s.Channel);
        return board;
    }, false, token);

    /// <inheritdoc/>
    public Task<Series> WidgetAsync(Actor actor, ProjectId project, DashboardId dashboard, WidgetId widget,
        MetricQuery query, CancellationToken token, long? revision = null, Design? preview = null)
    => _work.RunAsync(async () =>
    {
        var s = await _access.ReportAsync(actor, project);
        s.Demand(preview == null ? "admin editor viewer" : "admin editor");
        var board = (await _store.ListAsync(s.ProjectId, preview == null, dashboard)).SingleOrDefault(b =>
            b.Id == dashboard)
            ?? throw new Rejection("not_found");
        var metrics = await DefinitionsAsync(board, preview);
        if (preview != null)
            board = board.Advance(revision ?? throw new Rejection("missing_revision"), preview, metrics,
                _clock.Now);
        if (!s.CanView(board, metrics))
            throw new Rejection("not_found");
        if (actor == Actor.Visitor)
            board = s.ForVisitor(board);
        if (preview == null && revision.HasValue)
            Revision.Check(revision.Value, board.Revision);
        var w = board.Readings().SingleOrDefault(x => x.Id == widget)
            ?? throw new Rejection("not_found");
        var m = metrics.Single(x => x.Id == w.MetricId && x.Version == w.MetricVersion);
        s.Demand("admin editor viewer", m.Schema.Id);
        Widget.ValidateFilters(query, [w], [m]);
        var series = (await ReadWidgetsAsync(_catalog, [w], [(m, w.Bind(m, query))],
            _clock.Now)).Single();
        return series with
        {
            Link = preview == null
                ? s.LinkTo(dashboard) + "/" + board.Design.Pages.Single(page =>
                    page.Sections.SelectMany(s => s.Widgets).Any(item =>
                        item.Id == widget || item.RightAxis?.Id == widget)).Id
                : null
        };
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public Task<ImmutableDictionary<WidgetId, Series>> PageAsync(Actor actor, ProjectId project,
        DashboardId dashboard, PageId page, MetricQuery query, CancellationToken token, long revision,
        int? start = null, int? count = null, Design? preview = null)
        => _work.RunAsync(async () =>
    {
        var scope = await _access.ReportAsync(actor, project);
        scope.Demand(preview == null ? "admin editor viewer" : "admin editor");
        var board = (await _store.ListAsync(scope.ProjectId, preview == null, dashboard)).SingleOrDefault()
            ?? throw new Rejection("not_found");
        var metrics = await DefinitionsAsync(board, preview);
        var now = _clock.Now;
        if (preview != null)
            board = board.Advance(revision, preview, metrics, now);
        if (!scope.CanView(board, metrics))
            throw new Rejection("not_found");
        if (actor == Actor.Visitor)
            board = scope.ForVisitor(board);
        if (preview == null)
            Revision.Check(revision, board.Revision);
        var selected = board.Design.Pages.SingleOrDefault(p => p.Id == page)
            ?? throw new Rejection("not_found");
        var widgets = selected.Sections.SelectMany(s => s.Widgets)
            .SelectMany(w => w.Readings()).ToArray();
        Widget.ValidateFilters(query, widgets, metrics);
        if (start is < 0 || count is < 1 or > WIDGET_LIMIT)
            throw new Rejection("invalid_request");
        if (start.HasValue || count.HasValue)
            widgets = widgets.Skip(start ?? 0).Take(count ?? WIDGET_LIMIT).ToArray();
        if (widgets.Length > WIDGET_LIMIT)
            throw new Rejection("too_many_points");
        var result = ImmutableDictionary.CreateBuilder<WidgetId, Series>();
        if (widgets.Length == 0)
            return result.ToImmutable();
        var readings = widgets.Select(widget =>
        {
            var metric = metrics.Single(m => m.Id == widget.MetricId && m.Version == widget.MetricVersion);
            scope.Demand("admin editor viewer", metric.Schema.Id);
            return (metric, widget.Bind(metric, query));
        }).ToArray();
        var values = await ReadWidgetsAsync(_catalog, widgets, readings, now);
        if (values.Sum(ReadingCount) > Series.PAGE_LIMIT)
            throw new Rejection("too_many_points");
        var link = preview == null ? scope.LinkTo(dashboard) + "/" + page : null;
        for (var i = 0; i < widgets.Length; i++)
            result.Add(widgets[i].Id, values[i] with
            {
                Link = link
            });
        return result.ToImmutable();
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public Task<(string Name, string[] Values)> VisitorChoicesAsync(Actor actor, ProjectId address,
        DashboardId dashboard, WidgetId widget, FieldId field, long revision, MetricQuery query,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        var visitor = actor == Actor.Visitor;
        if (!visitor && (actor.Service || actor.Channel == "demo"))
            throw new Rejection("forbidden");
        var scope = await _access.ReportAsync(actor, address);
        if (!visitor)
            scope.Demand("admin");
        var live = (await _store.ListAsync(scope.ProjectId, true, dashboard)).SingleOrDefault()
            ?? throw new Rejection("not_found");
        var board = visitor ? scope.ForVisitor(live) :
            live.ForVisitor(scope.ProjectId, [new PublicationApproval(dashboard, live.Revision)]);
        Revision.Check(revision, board.Revision);
        var source = board.Widgets.SingleOrDefault(w => w.Id == widget && w.LinkedFields().Contains(field))
            ?? throw new Rejection("not_found");
        var metric = (await _catalog.PinnedAsync(scope.ProjectId, [source])).Single();
        Widget.ValidateFilters(query, [source], [metric]);
        var dimension = metric.Schema.Fields.Single(f => f.Id == field);
        var bound = source.Bind(metric, query) with
        {
            GroupBy = dimension.Key,
            Interval = "total"
        };
        metric.Check(bound);
        var result = await _catalog.QueryAsync(metric, bound, _clock.Now);
        var labels = result.Points.Select(p => p.Group).OfType<string>().Distinct().Order().ToArray();
        return (dimension.Name, labels);
    }, false, token, snapshot: true);

    /// <summary>
    /// Calculates display readings for a published page, preview or captured report.
    /// </summary>
    /// <param name="catalog">
    /// Catalog participating in the current transaction.
    /// </param>
    /// <param name="widgets">
    /// Page readings in layout order.
    /// </param>
    /// <param name="bindings">
    /// Pinned metrics and resolved filters in the same order.
    /// </param>
    /// <param name="now">
    /// Common time used to determine freshness.
    /// </param>
    /// <returns>
    /// Series including configured comparisons, trends and targets.
    /// </returns>
    internal static async Task<Series[]> ReadWidgetsAsync(ICatalog catalog, Widget[] widgets,
        (MetricDefinition Metric, MetricQuery Query)[] bindings, DateTime now)
    {
        if (!widgets.Any(widget => NeedsPrior(widget) || widget.ShowGoal || widget.Analysis != null))
            return await catalog.ReadPageAsync(bindings, now);
        // Resolve both periods in one snapshot, through the same dataset generation and series cache.
        var readings = await catalog.ReadPageAsync(WithPrevious(widgets, bindings), now);
        var previousIndex = widgets.Length;
        var result = new Series[widgets.Length];
        for (var index = 0; index < widgets.Length; index++)
        {
            var widget = widgets[index];
            var current = widget.Analysis?.Transform(readings[index]) ?? readings[index];
            if (widget.Ranking != null)
                current = PeriodComparison.ByGroup(current, readings[previousIndex++]);
            result[index] = current with
            {
                Goal = widget.ShowGoal ? bindings[index].Metric.Goal : null,
                Previous = widget.ComparePrevious || widget.Analysis?.IsShifted() == true
                    ? PeriodComparison.Between(current, readings[previousIndex++]) : null,
                Sparkline = widget.Analysis?.Sparkline == true ? readings[previousIndex++].Points : null
            };
        }
        return result;
    }

    private static int ReadingCount(Series series) =>
        series.Points.Length + (series.Sparkline?.Length ?? 0);

    private static bool NeedsPrior(Widget widget) =>
        widget.ComparePrevious || widget.Ranking != null || widget.Analysis?.IsShifted() == true;

    private static (MetricDefinition Metric, MetricQuery Query)[] WithPrevious(Widget[] widgets,
        (MetricDefinition Metric, MetricQuery Query)[] bindings)
    {
        if (!widgets.Any(w => NeedsPrior(w) || w.Analysis?.Sparkline == true))
            return bindings;
        var requests = bindings.ToList();
        for (var index = 0; index < widgets.Length; index++)
        {
            var widget = widgets[index];
            var (metric, query) = bindings[index];
            if (NeedsPrior(widget))
                requests.Add((metric, widget.Analysis?.IsShifted() == true
                    ? widget.Analysis.Reference(query) : query.Previous()));
            if (widget.Analysis?.Sparkline == true)
                requests.Add((metric, query with
                {
                    Interval = "day"
                }));
        }
        return [.. requests];
    }

    private Task<MetricDefinition[]> DefinitionsAsync(Dashboard board, Design? changes)
    {
        var snapshot = changes == null ? board :
            new Dashboard(board.ProjectId, board.Id, board.Revision, changes, null);
        return _catalog.PinnedAsync(snapshot.ProjectId, snapshot.Readings());
    }

    private async Task CheckLinksAsync(Dashboard board, MetricDefinition[] catalog)
    {
        var related = board.Design.Pages.SelectMany(p => p.Sections).SelectMany(s => s.Blocks ?? [])
            .Select(b => b.Dashboard).OfType<DashboardId>().ToHashSet();
        if (related.Contains(board.Id) ||
            related.Count > 0 && !await _store.PublishedAsync(board.ProjectId, related))
            throw new Rejection("invalid_section");
        var links = board.Widgets.Where(widget => widget.Detail != null);
        foreach (var group in links.GroupBy(widget => widget.Detail!.Dashboard))
        {
            var target = group.Key == board.Id && board.Template != null ? board :
                (await _store.ListAsync(board.ProjectId, true, group.Key)).SingleOrDefault();
            foreach (var widget in group)
            {
                var metric = catalog.Single(m => m.Id == widget.MetricId &&
                    m.Version == widget.MetricVersion);
                var field = widget.GroupBy == null ? null :
                    metric.Schema.Fields.Single(f => f.Key == widget.GroupBy).Id;
                widget.Detail!.RequireTarget(target, field);
                if (board.Id == group.Key)
                {
                    if (board.Design.Pages.Any(page => page.Id == widget.Detail.Page &&
                        page.Sections.Any(section => section.Widgets.Contains(widget))))
                        throw new Rejection("invalid_widget");
                    widget.Detail.RequireTarget(board, field);
                }
            }
        }
    }

    /// <inheritdoc/>
    public async Task<ImmutableArray<Series>> PreviewAsync(Dashboard draft,
        MetricDefinition[] catalog)
    {
        var now = _clock.Now;
        var period = DefaultPeriod(draft, now);
        var versions = catalog.ToDictionary(m => (m.Id, m.Version));
        var samples = ImmutableArray.CreateBuilder<Series>();
        var count = 0;
        foreach (var batch in draft.Readings().Chunk(WIDGET_LIMIT))
        {
            var bindings = batch.Select(widget =>
            {
                var metric = versions[(widget.MetricId, widget.MetricVersion)];
                return (metric, widget.Bind(metric, period));
            }).ToArray();
            var readings = await ReadWidgetsAsync(_catalog, batch, bindings, now);
            count += readings.Sum(ReadingCount);
            if (count > Series.PAGE_LIMIT)
                throw new Rejection("too_many_points");
            samples.AddRange(readings);
        }
        return samples.ToImmutable();
    }

    private static MetricQuery DefaultPeriod(Dashboard board, DateTime now)
    {
        const int DEFAULT_DAYS = 30;
        var until = DateOnly.FromDateTime(now).AddDays(1);
        return new MetricQuery(board.Design.From ?? until.AddDays(-DEFAULT_DAYS),
            board.Design.To ?? until, "total", null,
            ImmutableDictionary<string, string>.Empty);
    }

    private async Task VerifyPublicationAsync(Dashboard board, MetricDefinition[] catalog, DateTime now)
    {
        var range = DefaultPeriod(board, now);
        var versions = catalog.ToDictionary(metric => (metric.Id, metric.Version));
        foreach (var batch in board.Readings().Chunk(WIDGET_LIMIT))
        {
            var bindings = batch.Select(widget =>
            {
                var metric = versions[(widget.MetricId, widget.MetricVersion)];
                return (metric, widget.Bind(metric, range));
            }).ToArray();
            await VerifyBatchAsync(WithPrevious(batch, bindings), now);
        }
    }

    private async Task VerifyBatchAsync((MetricDefinition Metric, MetricQuery Query)[] bindings, DateTime now)
    {
        try
        {
            await _catalog.ReadPageAsync(bindings, now);
        }
        catch (Rejection refusal) when (refusal.Code == "too_many_points" && bindings.Length > 1)
        {
            // A combined read can exceed the response budget while each widget is valid.
            var middle = bindings.Length / 2;
            await VerifyBatchAsync(bindings[..middle], now);
            await VerifyBatchAsync(bindings[middle..], now);
        }
    }

    private const int WIDGET_LIMIT = 16;
    private readonly IReviewGuard _reviews;
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IBoardStore _store;
    private readonly ICatalog _catalog;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
}

using System.Collections.Immutable;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Authorizes the designer and published dashboard views.
/// </summary>
public sealed class Boards : IBoards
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
    public Boards(IWork work, IAccess access, IBoardStore store, ICatalog catalog, IRegistry registry,
        IClock clock)
    {
        _work = work;
        _access = access;
        _store = store;
        _catalog = catalog;
        _registry = registry;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<DashboardTemplate> ExportAsync(Actor actor, ProjectId project, DashboardId id,
        long revision, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await _access.ReportAsync(actor, project);
        scope.Demand("admin editor");
        var board = (await _store.ListAsync(scope.ProjectId, true, id, allowed: scope.Allowed))
            .SingleOrDefault() ?? throw new Rejection("not_found");
        Revision.Check(revision, board.Revision);
        var catalog = await _catalog.PinnedAsync(scope.ProjectId, board.Widgets);
        if (!scope.CanView(board, catalog))
            throw new Rejection("not_found");
        return DashboardTemplate.Capture(board, catalog);
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public Task<Dashboard[]> ListAsync(
        Actor actor, ProjectId project, bool draft, CancellationToken token, DashboardId? dashboard = null,
        int offset = 0, int? limit = null)
    => _work.RunAsync(async () =>
    {
        var s = await _access.ReportAsync(actor, project);
        s.Demand(draft ? "admin editor" : "admin editor viewer");
        var boards = await _store.ListAsync(s.ProjectId, !draft, dashboard, offset, limit, s.Allowed);
        if (s.Allowed == null)
            return boards;
        var metrics = await _catalog.PinnedAsync(s.ProjectId, boards.SelectMany(b => b.Widgets));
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
            var catalog = await DefinitionsAsync(old, input);
            var now = _clock.Now;
            board = old.Advance(expected, input, catalog, now);
            await CheckLinksAsync(board, catalog);
            if (input == null)
                await VerifyPublicationAsync(board, catalog, now);
        }
        await _store.SaveAsync(board);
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
        else if (revision.HasValue)
            Revision.Check(revision.Value, board.Revision);
        if (!s.CanView(board, metrics))
            throw new Rejection("not_found");
        var w = board.Widgets.SingleOrDefault(x => x.Id == widget) ?? throw new Rejection("not_found");
        var m = metrics.Single(x => x.Id == w.MetricId && x.Version == w.MetricVersion);
        s.Demand("admin editor viewer", m.Schema.Id);
        var series = (await ReadWidgetsAsync([w], [(m, w.Bind(m, query))], _clock.Now)).Single();
        return series with
        {
            Link = preview == null
                ? s.LinkTo(dashboard) + "/" + board.Design.Pages.Single(page =>
                    page.Sections.Any(section => section.Widgets.Any(item => item.Id == widget))).Id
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
        Revision.Check(revision, board.Revision);
        var metrics = await DefinitionsAsync(board, preview);
        var now = _clock.Now;
        if (preview != null)
            board = board.Advance(revision, preview, metrics, now);
        if (!scope.CanView(board, metrics))
            throw new Rejection("not_found");
        var selected = board.Design.Pages.SingleOrDefault(p => p.Id == page)
            ?? throw new Rejection("not_found");
        var widgets = selected.Sections.SelectMany(s => s.Widgets).ToArray();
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
        var values = await ReadWidgetsAsync(widgets, readings, now);
        if (values.Sum(series => series.Points.Length) > Series.PAGE_LIMIT)
            throw new Rejection("too_many_points");
        var link = preview == null ? scope.LinkTo(dashboard) + "/" + page : null;
        for (var i = 0; i < widgets.Length; i++)
            result.Add(widgets[i].Id, values[i] with
            {
                Link = link
            });
        return result.ToImmutable();
    }, false, token, snapshot: !actor.Service);

    private async Task<Series[]> ReadWidgetsAsync(Widget[] widgets,
        (MetricDefinition Metric, MetricQuery Query)[] bindings, DateTime now)
    {
        if (!widgets.Any(widget => NeedsPrior(widget) || widget.ShowGoal))
            return await _catalog.ReadPageAsync(bindings, now);
        // Resolve both periods in one snapshot, through the same dataset generation and series cache.
        var readings = await _catalog.ReadPageAsync(WithPrevious(widgets, bindings), now);
        var previousIndex = widgets.Length;
        var result = new Series[widgets.Length];
        for (var index = 0; index < widgets.Length; index++)
        {
            var widget = widgets[index];
            var current = readings[index];
            if (widget.Ranking != null)
                current = PeriodComparison.ByGroup(current, readings[previousIndex++]);
            result[index] = current with
            {
                Goal = widget.ShowGoal ? bindings[index].Metric.Goal : null,
                Previous = widget.ComparePrevious
                    ? PeriodComparison.Between(current, readings[previousIndex++]) : null
            };
        }
        return result;
    }

    private static bool NeedsPrior(Widget widget) => widget.ComparePrevious || widget.Ranking != null;

    private static (MetricDefinition Metric, MetricQuery Query)[] WithPrevious(Widget[] widgets,
        (MetricDefinition Metric, MetricQuery Query)[] bindings)
    {
        if (!widgets.Any(NeedsPrior))
            return bindings;
        var requests = bindings.ToList();
        for (var index = 0; index < widgets.Length; index++)
        {
            if (NeedsPrior(widgets[index]))
            {
                var (metric, query) = bindings[index];
                requests.Add((metric, query.Previous()));
            }
        }
        return [.. requests];
    }

    private Task<MetricDefinition[]> DefinitionsAsync(Dashboard board, Design? changes)
    {
        var snapshot = changes == null ? board :
            new Dashboard(board.ProjectId, board.Id, board.Revision, changes, null);
        return _catalog.PinnedAsync(snapshot.ProjectId, snapshot.Widgets);
    }

    private async Task CheckLinksAsync(Dashboard board, MetricDefinition[] catalog)
    {
        var links = board.Widgets.Where(widget => widget.Detail != null);
        foreach (var group in links.GroupBy(widget => widget.Detail!.Dashboard))
        {
            var target = (await _store.ListAsync(board.ProjectId, true, group.Key)).SingleOrDefault();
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

    private async Task VerifyPublicationAsync(Dashboard board, MetricDefinition[] catalog, DateTime now)
    {
        const int DEFAULT_DAYS = 30;
        var until = DateOnly.FromDateTime(now).AddDays(1);
        var range = new MetricQuery(board.Design.From ?? until.AddDays(-DEFAULT_DAYS),
            board.Design.To ?? until, "total", null,
            System.Collections.Immutable.ImmutableDictionary<string, string>.Empty);
        var versions = catalog.ToDictionary(metric => (metric.Id, metric.Version));
        foreach (var batch in board.Widgets.Chunk(WIDGET_LIMIT))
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
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IBoardStore _store;
    private readonly ICatalog _catalog;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
}

using System.Collections.Immutable;
using System.Diagnostics;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Captures and retrieves authorized reviews from the same calculations as the published dashboard.
/// </summary>
public sealed class Reports : IReports, IReportCapture
{
    /// <summary>
    /// Connects the report workflow to the caller's project transaction.
    /// </summary>
    /// <param name="work">
    /// Atomic operation coordinator.
    /// </param>
    /// <param name="access">
    /// Membership and project status checks.
    /// </param>
    /// <param name="boards">
    /// Source publications.
    /// </param>
    /// <param name="catalog">
    /// Pinned metrics and their aggregate readings.
    /// </param>
    /// <param name="store">
    /// Project report storage.
    /// </param>
    /// <param name="registry">
    /// Audit records.
    /// </param>
    /// <param name="clock">
    /// UTC clock for capture and expiry.
    /// </param>
    public Reports(IWork work, IAccess access, IBoardStore boards, ICatalog catalog,
        IReportStore store, IRegistry registry, IClock clock)
    {
        _work = work;
        _access = access;
        _boards = boards;
        _catalog = catalog;
        _store = store;
        _registry = registry;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<(ReportEdition Edition, bool Created)> DraftAsync(Actor actor, ProjectId project,
        EditionId id,
        DashboardId dashboard, PageId page, long publication, MetricQuery query,
        EditionId? previous, CancellationToken token) => _work.RunAsync(Workload.Report, async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        return await PrepareAsync(project, id, dashboard, page, publication, query,
            scope.Actor, scope.Channel, previous);
    }, false, token);

    /// <inheritdoc/>
    public async Task<ReportEdition> CaptureAsync(ProjectId project, EditionId id, DashboardId dashboard,
        PageId page, long publication, MetricQuery query, string actor, string viewName) =>
        (await PrepareAsync(project, id, dashboard, page, publication, query, actor, "scheduler",
            null, viewName)).Edition;

    /// <inheritdoc/>
    public Task<ReportCatalog> CatalogAsync(Actor actor, ProjectId project, ReportSearch search,
        (int Cursor, int Limit) window, CancellationToken token) =>
        _work.RunAsync(Workload.Report, async () =>
        {
            var scope = await AuthorizeAsync(actor, project, false);
            var visible = await _store.CatalogAsync(project, scope.Role != "viewer", _clock.Now);
            return search.Select(visible, window);
        }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<ReportSummary[]> ListAsync(Actor actor, ProjectId project, DashboardId dashboard,
        PageId page, CancellationToken token) => _work.RunAsync(Workload.Report, async () =>
    {
        var scope = await AuthorizeAsync(actor, project, false);
        var source = await SourceAsync(project, dashboard, page);
        return await _store.ListAsync(project, dashboard, page, scope.Role != "viewer",
            source.Revision, _clock.Now);
    }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<ReportEdition> ReadAsync(Actor actor, ProjectId project, EditionId id, bool live,
        CancellationToken token) => _work.RunAsync(Workload.Report, async () =>
    {
        var scope = await AuthorizeAsync(actor, project, false);
        var now = _clock.Now;
        var edition = await _store.FindAsync(project, id, now) ?? throw new Rejection("not_found");
        if (scope.Role == "viewer" && edition.Status != "published")
            throw new Rejection("not_found");
        var (source, revision, name) = await SourceAsync(project, edition.Dashboard, edition.Page);
        edition = edition with
        {
            CurrentPublication = revision,
            DashboardName = edition.DashboardName ?? name,
            Readings = edition.ResolveReadings(source, revision),
            OriginalAvailable = await CheckOriginalAsync(project, edition, now)
        };
        if (!live)
            return edition;
        Revision.Check(edition.Publication, revision);
        return await RenderAsync(project, edition, source, now);
    }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<ReportEdition> ApproveAsync(Actor actor, ProjectId project, EditionId id, long expected,
        string? reason, CancellationToken token) => _work.RunAsync(Workload.Report, async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        var now = _clock.Now;
        var edition = await _store.FindAsync(project, id, now) ?? throw new Rejection("not_found");
        Revision.Check(expected, edition.Revision);
        var (_, publication, _) = await SourceAsync(project, edition.Dashboard, edition.Page);
        Revision.Check(edition.Publication, publication);
        var original = edition.Previous is { } prior ? await _store.FindAsync(project, prior, now) : null;
        var next = edition.Approve(reason, now, original);
        await _store.UpdateAsync(project, next);
        await _registry.AuditAsync(project, scope.Actor, "report.publish", id.ToString(),
            "ok", scope.Channel);
        return next with
        {
            OriginalAvailable = original == null ? null : true
        };
    }, false, token);

    /// <inheritdoc/>
    public Task<ReportEdition> WithdrawAsync(Actor actor, ProjectId project, EditionId id, long expected,
        CancellationToken token) => _work.RunAsync(Workload.Report, async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        var now = _clock.Now;
        var edition = await _store.FindAsync(project, id, now) ?? throw new Rejection("not_found");
        Revision.Check(expected, edition.Revision);
        await SourceAsync(project, edition.Dashboard, edition.Page);
        var next = edition.Withdraw();
        await _store.UpdateAsync(project, next);
        await _registry.AuditAsync(project, scope.Actor, "report.withdraw", id.ToString(),
            "ok", scope.Channel);
        return next with
        {
            OriginalAvailable = await CheckOriginalAsync(project, next, now)
        };
    }, false, token);

    private async Task<bool?> CheckOriginalAsync(ProjectId project, ReportEdition edition, DateTime now) =>
        edition.Previous is { } id
            ? edition.CanCompareOriginal(await _store.FindAsync(project, id, now), now) : null;

    private async Task<(ReportEdition Edition, bool Created)> PrepareAsync(ProjectId project, EditionId id,
        DashboardId dashboard,
        PageId page, long publication, MetricQuery query, string actor, string channel, EditionId? previous,
        string? viewName = null)
    {
        var now = _clock.Now;
        query = ReportEdition.Normalize(query);
        var (source, revision, name) = await SourceAsync(project, dashboard, page);
        var existing = await _store.FindAsync(project, id, now);
        if (existing != null)
        {
            existing.RequireReplay(dashboard, page, publication, query, previous);
            return (existing with
            {
                OriginalAvailable = await CheckOriginalAsync(project, existing, now)
            }, false);
        }
        Revision.Check(publication, revision);
        var original = previous == null ? null :
            await _store.FindAsync(project, previous, now) ?? throw new Rejection("not_found");
        var draft = new ReportEdition(id, dashboard, page, revision, source.Name, now,
            now.AddDays(ReportCapacity.RETENTION_DAYS), false, INITIAL_REVISION, "draft", null,
            previous, query, [], DashboardName: name, ViewName: original?.ViewName ?? viewName);
        if (original != null && original.Status != "published")
            throw new Rejection("invalid_request");
        var available = draft.CanCompareOriginal(original, now);
        if (available == false)
            throw new Rejection("batch_conflict");
        var started = Stopwatch.GetTimestamp();
        ReportEdition result;
        try
        {
            result = await RenderAsync(project, draft, source, now);
        }
        finally
        {
            var workload = channel == "scheduler" ? Workload.Review : Workload.Report;
            Operations.RecordWork(Operations.Rendering, workload, Stopwatch.GetElapsedTime(started));
        }
        await _store.InsertAsync(project, result);
        await _registry.AuditAsync(project, actor, "report.capture", id.ToString(), "ok", channel);
        return (result with
        {
            OriginalAvailable = available
        }, true);
    }

    private async Task<ReportEdition> RenderAsync(ProjectId project, ReportEdition edition,
        DashboardPage source, DateTime now)
    {
        var widgets = ReportEdition.Select(source, edition.Selection);
        var metrics = await _catalog.PinnedAsync(project, widgets);
        var inputs = widgets.Select(widget =>
        {
            var metric = metrics.SingleOrDefault(m => m.Id == widget.MetricId &&
                m.Version == widget.MetricVersion) ?? throw new Rejection("unknown_metric");
            return (metric, query: widget.Bind(metric, edition.Selection));
        }).ToArray();
        var values = await Boards.ReadWidgetsAsync(_catalog, widgets, inputs, now);
        if (values.Sum(v => v.Points.Length + (v.Sparkline?.Length ?? 0)) > Series.PAGE_LIMIT)
            throw new Rejection("too_many_points");
        var labels = ImmutableDictionary.CreateBuilder<string, string>(StringComparer.Ordinal);
        var readings = ImmutableArray.CreateBuilder<ReportReading>();
        var incomplete = false;
        var displayed = 0;
        for (var index = 0; index < widgets.Length; index++)
        {
            var widget = widgets[index];
            var safe = values[index] with
            {
                Link = null,
                SourceToken = null,
                Generation = null
            };
            var (metric, query) = inputs[index];
            foreach (var field in widget.LinkedFields())
            {
                var key = field.ToString();
                labels.TryAdd(key, metric.Schema.Fields.Single(column => column.Id == field).Name);
            }
            var reading = new ReportReading(widget.Id, widget.Title, widget.MetricId, widget.Layout, safe,
                query.GroupBy != null, ReportCalculation.From(widget, metric.Aggregation),
                ReportPresentation.From(source, widget));
            reading = reading.WithGaps(query);
            displayed += reading.Data.Points.Length + (reading.Data.Sparkline?.Length ?? 0);
            if (displayed > Series.PAGE_LIMIT)
                throw new Rejection("too_many_points");
            incomplete |= reading.RequiresReview();
            readings.Add(reading);
        }
        return edition with
        {
            SelectionLabels = labels.ToImmutable(),
            Readings = readings.ToImmutable(),
            Incomplete = incomplete,
            CapturedAt = now
        };
    }

    private async Task<(DashboardPage Page, long Revision, string Name)> SourceAsync(ProjectId project,
        DashboardId dashboard, PageId page)
    {
        var board = (await _boards.ListAsync(project, true, dashboard)).SingleOrDefault()
            ?? throw new Rejection("not_found");
        var source = board.Design.Pages.SingleOrDefault(p => p.Id == page)
            ?? throw new Rejection("not_found");
        return (source, board.Revision, board.Design.Name);
    }

    private async Task<Scope> AuthorizeAsync(Actor actor, ProjectId project, bool write)
    {
        if (actor == Actor.Visitor || actor.Service || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, write, false);
        if (scope.Project.Archived || scope.Allowed != null)
            throw new Rejection("forbidden");
        scope.Demand(write ? "admin editor" : "admin editor viewer");
        return scope;
    }

    private const long INITIAL_REVISION = 1;
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IBoardStore _boards;
    private readonly ICatalog _catalog;
    private readonly IReportStore _store;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
}

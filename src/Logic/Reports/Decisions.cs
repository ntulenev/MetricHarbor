using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Coordinates private editorial decisions inside the same project lock as membership and report changes.
/// </summary>
public sealed class Decisions : IDecisions
{
    /// <summary>
    /// Connects decision commands to report and operational data.
    /// </summary>
    /// <param name="work">
    /// Atomic project transaction.
    /// </param>
    /// <param name="access">
    /// Current project membership and permissions.
    /// </param>
    /// <param name="reports">
    /// Retained report editions.
    /// </param>
    /// <param name="boards">
    /// Current published dashboard pages.
    /// </param>
    /// <param name="catalog">
    /// Pinned metric definitions.
    /// </param>
    /// <param name="quality">
    /// Eligible assignees and existing delivery findings.
    /// </param>
    /// <param name="store">
    /// Separate decision history.
    /// </param>
    /// <param name="registry">
    /// Audit trail without private note text.
    /// </param>
    /// <param name="clock">
    /// Current UTC time.
    /// </param>
    public Decisions(IWork work, IAccess access, IReportStore reports, IBoardStore boards, ICatalog catalog,
        IQualityStore quality, IDecisionStore store, IRegistry registry, IClock clock)
    {
        _work = work;
        _access = access;
        _reports = reports;
        _boards = boards;
        _catalog = catalog;
        _quality = quality;
        _store = store;
        _registry = registry;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<ReportDecision> RecordAsync(Actor actor, ProjectId project,
        DecisionRequest input, CancellationToken token) =>
        _work.RunAsync(Workload.Report, async () =>
        {
            var scope = await AuthorizeAsync(actor, project, true);
            if (input.Edition == null || input.Widget == null || input.Point == null)
                throw new Rejection("invalid_request");
            var now = _clock.Now;
            var edition = await _reports.FindAsync(project, input.Edition, now)
                ?? throw new Rejection("not_found");
            var board = (await _boards.ListAsync(project, true, edition.Dashboard)).SingleOrDefault();
            if (board == null || !board.Design.Pages.Any(p => p.Id == edition.Page))
                throw new Rejection("not_found");
            var anchor = new ReportAnchor(input.Edition, input.Widget, input.Point.Value);
            var decision = ReportDecision.Record(new(Guid.NewGuid()), project, anchor, edition,
                input.Note, input.Issue, new(Guid.Parse(scope.Actor)), now);
            if (input.Issue != null)
            {
                var issue = await _quality.FindAsync(project, input.Issue);
                var reading = edition.Readings.Single(r => r.Widget == input.Widget);
                var metric = (await _catalog.ListAsync(project, false, key: reading.Data.MetricKey,
                    version: reading.Data.Version)).SingleOrDefault();
                if (metric == null || metric.Id != reading.Metric || metric.Schema.Id != issue.Dataset)
                    throw new Rejection("invalid_request");
                issue.RequireActive();
            }
            return await SaveAsync(scope, decision);
        }, false, token);

    /// <inheritdoc/>
    public Task<ReportDecision> ChangeAsync(Actor actor, ProjectId project,
        DecisionId id, DecisionChange input, long expected, CancellationToken token) =>
        _work.RunAsync(Workload.Report, async () =>
        {
            var scope = await AuthorizeAsync(actor, project, true);
            var now = _clock.Now;
            var current = await CurrentAsync(project, id, now);
            var next = current.Change(input, expected, new(Guid.Parse(scope.Actor)), now);
            if (input.Owner != null && !await _quality.EligibleAsync(project, input.Owner))
                throw new Rejection("invalid_members");
            return await SaveAsync(scope, next);
        }, false, token);

    /// <inheritdoc/>
    public Task<ReportDecision> ReadAsync(Actor actor, ProjectId project,
        DecisionId id, CancellationToken token) =>
        _work.RunAsync(Workload.Report, async () =>
        {
            await AuthorizeAsync(actor, project, false);
            return await CurrentAsync(project, id, _clock.Now);
        }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<DecisionPage> ListAsync(Actor actor, ProjectId project,
        DecisionSearch search, (int Cursor, int Limit) window, CancellationToken token) =>
        _work.RunAsync(Workload.Report, async () =>
        {
            await AuthorizeAsync(actor, project, false);
            return await _store.ListAsync(project, _clock.Now, search, null, window);
        }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<DecisionPage> HistoryAsync(Actor actor, ProjectId project,
        DecisionId id, (int Cursor, int Limit) window, CancellationToken token) =>
        _work.RunAsync(Workload.Report, async () =>
        {
            await AuthorizeAsync(actor, project, false);
            var result = await _store.ListAsync(project, _clock.Now, _all, id, window);
            return result.Total == 0 ? throw new Rejection("not_found") : result;
        }, false, token, snapshot: true);

    private async Task<ReportDecision> CurrentAsync(ProjectId project, DecisionId id, DateTime now)
    {
        var result = await _store.ListAsync(project, now, _all, id, (0, 1));
        return result.Items.SingleOrDefault() ?? throw new Rejection("not_found");
    }

    private async Task<Scope> AuthorizeAsync(Actor actor, ProjectId project, bool write)
    {
        if (actor == Actor.Visitor || actor.Service || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, write, false);
        if (scope.Project.Archived || scope.Allowed != null)
            throw new Rejection("forbidden");
        scope.Demand("admin editor");
        return scope;
    }

    private async Task<ReportDecision> SaveAsync(Scope scope, ReportDecision decision)
    {
        await _store.AppendAsync(decision);
        await _registry.AuditAsync(decision.Project, scope.Actor, "decision." + decision.Action,
            decision.Id.ToString(), "ok", scope.Channel);
        return decision;
    }

    private static readonly DecisionSearch _all = new(null, null, null, null);
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IReportStore _reports;
    private readonly IBoardStore _boards;
    private readonly ICatalog _catalog;
    private readonly IQualityStore _quality;
    private readonly IDecisionStore _store;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
}

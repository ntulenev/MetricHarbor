using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Applies catalog visibility and exposes one calculation engine to every transport.
/// </summary>
public sealed class Metrics : IMetrics
{
    /// <summary>
    /// Connects the metrics dependencies.
    /// </summary>
    /// <param name="work">
    /// Runs this use case and its audit event in one transaction.
    /// </param>
    /// <param name="access">
    /// Resolves the caller's current project permissions.
    /// </param>
    /// <param name="catalog">
    /// Resolves versioned metrics and evaluates their measurements.
    /// </param>
    /// <param name="registry">
    /// Loads project state and records authorized operations.
    /// </param>
    /// <param name="store">
    /// Reads source definitions and persists observations.
    /// </param>
    /// <param name="clock">
    /// Supplies UTC times for validity and freshness decisions.
    /// </param>
    /// <param name="boards">
    /// Publication store for scope-aware navigation links.
    /// </param>
    /// <param name="quality">
    /// Provides delivery evidence within the authorized read transaction.
    /// </param>
    public Metrics(IWork work, IAccess access, ICatalog catalog, IRegistry registry, IDataStore store,
        IClock clock, IBoardStore boards, IQualityStore quality)
    {
        _quality = quality;
        _boards = boards;
        _work = work;
        _access = access;
        _catalog = catalog;
        _registry = registry;
        _store = store;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<MetricMatch[]> DiscoverAsync(Actor actor, ProjectId project, string? search, int offset,
        int? limit, CancellationToken token)
        => _work.RunAsync(async () =>
    {
        const int PAGE_SIZE = 50;
        var scope = await _access.ReportAsync(actor, project);
        scope.Demand("admin editor viewer");
        if (actor == Actor.Visitor)
            throw new Rejection("not_found");
        var text = string.IsNullOrWhiteSpace(search) ? string.Empty : Label.Require(search);
        return await _catalog.DiscoverAsync(scope, text, offset, limit ?? PAGE_SIZE);
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public Task<(MetricDefinition[] Items, bool CanEdit)> ListAsync(Actor actor, ProjectId project,
        CancellationToken token, DashboardId? dashboard = null, int offset = 0, int? limit = null,
        DatasetId? dataset = null, MetricKey? key = null, int? version = null)
    => _work.RunAsync(async () =>
    {
        var (scope, metrics) = await VisibleAsync(actor, project, dashboard, offset, limit, dataset, key,
            version);
        return (metrics, scope.Role != "viewer" && actor.Channel != "client");
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public Task<MetricDefinition> SaveAsync(Actor actor, ProjectId project, Calculation input, long expected,
        CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, true, false);
        s.Demand("admin editor");
        var schema = await _store.GetAsync(project, input.DatasetId);
        var old = (await _catalog.ListAsync(project, false, limit: 1, key: input.Key)).SingleOrDefault();
        if (expected == 0 && old != null)
            throw new Rejection("duplicate_key");
        Revision.Check(expected, old?.Version ?? 0);
        var metric = new MetricDefinition(old?.Id ?? new(Guid.NewGuid()), input.Key, input.Name,
            input.Description, input.Owner, schema, input.ValueField, input.Aggregation, input.Unit,
            input.Precision, input.Dimensions, (old?.Version ?? 0) + 1, input.FreshnessHours, input.Goal,
            input.DenominatorField, input.Category,
            input.WeightField, input.Condition);
        await _catalog.SaveAsync(metric);
        await _registry.AuditAsync(project, s.Actor, "metric.save", metric.Id.ToString(), "ok", s.Channel);
        return metric;
    }, false, token);

    /// <inheritdoc/>
    public Task<Series> PreviewAsync(Actor actor, ProjectId project, Calculation input, MetricQuery query,
        CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var scope = await _access.ReportAsync(actor, project);
        scope.Demand("admin editor");
        var schema = await _store.GetAsync(project, input.DatasetId);
        var metric = new MetricDefinition(new(Guid.NewGuid()), input.Key, input.Name, input.Description,
            input.Owner, schema, input.ValueField, input.Aggregation, input.Unit, input.Precision,
            input.Dimensions, 1, input.FreshnessHours, input.Goal, input.DenominatorField, input.Category,
            input.WeightField, input.Condition);
        var result = await _catalog.QueryAsync(metric, query, _clock.Now);
        return result with
        {
            Goal = metric.Goal
        };
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public Task<Series> QueryAsync(Actor actor, ProjectId project, MetricKey key, int? version,
        MetricQuery query, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var (scope, metrics) = await VisibleAsync(actor, project, limit: 1, key: key, version: version);
        var metric = metrics.FirstOrDefault(m => m.Key == key && (version == null || m.Version == version)) ??
            throw new Rejection("not_found");
        var series = await _catalog.QueryAsync(metric, query, _clock.Now);
        if (actor != Actor.Visitor)
            series = series with
            {
                Goal = metric.Goal
            };
        if (scope.Allowed == null && actor != Actor.Visitor)
            return series;
        var board = await _boards.FindPublicationAsync(metric, scope.Allowed);
        return series with
        {
            Link = board == null ? null : scope.LinkTo(board)
        };
    }, false, token, snapshot: !actor.Service);

    /// <inheritdoc/>
    public Task<MetricDefinition[]> VisitorPreviewAsync(Actor actor, ProjectId project,
        DashboardId dashboard, long publication, int offset, int? limit, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
                throw new Rejection("forbidden");
            var scope = await _access.ReportAsync(actor, project);
            scope.Demand("admin");
            var live = (await _boards.ListAsync(project, true, dashboard)).SingleOrDefault()
                ?? throw new Rejection("not_found");
            Revision.Check(publication, live.Revision);
            var visible = live.ForVisitor(project, [new PublicationApproval(dashboard, publication)]);
            return await VisitorCatalogAsync(project, visible, offset, limit);
        }, false, token, snapshot: true);

    private async Task<MetricDefinition[]> VisitorCatalogAsync(ProjectId project, Dashboard visible,
        int offset, int? limit)
    {
        var readings = visible.Readings().ToArray();
        var pinned = await _catalog.PinnedAsync(project, readings);
        return pinned.OrderBy(m => m.Key.Value, StringComparer.Ordinal)
            .ThenByDescending(m => m.Version).Skip(offset).Take(limit ?? int.MaxValue)
            .Select(m => m.ForVisitor(readings)).ToArray();
    }

    /// <inheritdoc/>
    public Task<PortfolioEntry[]> PortfolioAsync(Actor actor, PortfolioRequest request,
        CancellationToken token)
    => _work.RunAsync(async () =>
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        request.Validate();
        var result = new List<PortfolioEntry>();
        var authorized = new List<(PortfolioSelection Pin, MetricDefinition Metric, Dashboard Board)>();
        var now = _clock.Now;
        var total = new MetricQuery(request.From, request.To, "total", null,
            System.Collections.Immutable.ImmutableDictionary<string, string>.Empty);
        foreach (var pin in request.Selections)
        {
            var membership = await _registry.MembershipAsync(actor, pin.Project);
            if (membership is not { Role: "viewer" or "admin" or "editor", Blocked: false, Archived: false })
                throw new Rejection("not_found");
            var metrics = await _catalog.ListAsync(pin.Project, true, pin.Dashboard, 0, 1, null,
                pin.Key, pin.Version);
            var metric = metrics.SingleOrDefault() ?? throw new Rejection("not_found");
            var board = (await _boards.ListAsync(pin.Project, true, pin.Dashboard)).SingleOrDefault()
                ?? throw new Rejection("not_found");
            authorized.Add((pin, metric, board));
        }
        // Resolve every membership and pin before disclosing a selection-specific refusal.
        foreach (var (pin, metric, board) in authorized)
        {
            if (metric.Aggregation == MetricDefinition.PERCENT_OF_TOTAL)
                throw new Rejection("invalid_dimension");
            Series[] series;
            try
            {
                series = await _catalog.ReadPageAsync([(metric, total),
                    (metric, total with { Interval = "day" })], now);
            }
            catch (Rejection failure) when (failure.Code is "incompatible_grain" or "negative_weight")
            {
                throw new Rejection(failure.Code, result.Count + 1, "selections");
            }
            var evidence = await _quality.EvidenceAsync(metric.Schema, request.From, request.To);
            var state = evidence?.Schedule.Rule.Coverage(request.From, request.To, evidence, now,
                TimeZoneInfo.FindSystemTimeZoneById(metric.Schema.TimeZone)) ?? "off";
            result.Add(new(pin, board.Revision, metric, series[0], series[1])
            {
                Source = PortfolioSource.Locate(board.Design, metric),
                QualityVerified = state is "off" or "not_due" or "verified",
                QualityState = state,
                MonitoredFrom = evidence?.FirstPeriod
            });
        }
        return result.ToArray();
    }, false, token, snapshot: true);

    private async Task<(ReportScope Scope, MetricDefinition[] Metrics)> VisibleAsync(Actor actor,
        ProjectId project, DashboardId? dashboard = null, int offset = 0, int? limit = null,
        DatasetId? dataset = null, MetricKey? key = null, int? version = null)
    {
        var scope = await _access.ReportAsync(actor, project);
        scope.Demand("admin editor viewer");
        if (actor == Actor.Visitor)
        {
            if (dashboard == null || key != null || dataset != null || version != null)
                throw new Rejection("not_found");
            var live = (await _boards.ListAsync(scope.ProjectId, true, dashboard)).SingleOrDefault()
                ?? throw new Rejection("not_found");
            var visible = scope.ForVisitor(live);
            return (scope, await VisitorCatalogAsync(scope.ProjectId, visible, offset, limit));
        }
        var published = scope.Role == "viewer" || actor.Channel == "client";
        IReadOnlyCollection<DatasetId>? allowed = scope.Allowed;
        if (dataset != null)
        {
            if (allowed != null && !allowed.Contains(dataset))
                return (scope, []);
            allowed = [dataset];
        }
        var catalog = await _catalog.ListAsync(scope.ProjectId, published || dashboard != null,
            dashboard, offset, limit, allowed, key, version);
        return (scope, catalog);
    }
    private readonly IQualityStore _quality;
    private readonly IBoardStore _boards;
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly ICatalog _catalog;
    private readonly IRegistry _registry;
    private readonly IDataStore _store;
    private readonly IClock _clock;
}

using System.Collections.Immutable;
using System.Globalization;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Serializes project alert configuration, evaluation and response.
/// </summary>
public sealed class Alerts : IAlerts
{
    /// <summary>
    /// Binds alert operations to existing project transactions.
    /// </summary>
    /// <param name="work">
    /// Transaction coordinator.
    /// </param>
    /// <param name="access">
    /// Access policy.
    /// </param>
    /// <param name="catalog">
    /// Metric reader.
    /// </param>
    /// <param name="store">
    /// Monitor persistence.
    /// </param>
    /// <param name="directory">
    /// Responder directory.
    /// </param>
    /// <param name="registry">
    /// Project locks and audit.
    /// </param>
    /// <param name="clock">
    /// UTC time source.
    /// </param>
    /// <param name="data">
    /// Current dataset state.
    /// </param>
    /// <param name="markers">
    /// Published projection.
    /// </param>
    public Alerts(IWork work, IAccess access, ICatalog catalog, IAlertStore store, IQualityStore directory,
        IRegistry registry, IClock clock, IDataStore data, IMarkerStore markers)
    {
        _work = work;
        _access = access;
        _catalog = catalog;
        _store = store;
        _directory = directory;
        _registry = registry;
        _clock = clock;
        _data = data;
        _markers = markers;
    }

    /// <inheritdoc/>
    public Task<AlertMarker[]> MarkersAsync(Actor actor, ProjectId project, DashboardId board,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, false, false);
        scope.Demand("admin editor viewer");
        if (scope.Allowed != null || scope.Project.Archived)
            throw new Rejection("forbidden");
        return await _markers.MarkersAsync(project, board);
    }, false, token);

    /// <inheritdoc/>
    public Task<AlertWatch[]> ListAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            await AuthorizeAsync(actor, project, false);
            return await _store.ListAsync(project);
        }, false, token);

    /// <inheritdoc/>
    public Task<AlertWatch> ConfigureAsync(Actor actor, ProjectId project, MetricKey key, int version,
        AlertRule rule, long expected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        scope.Demand("admin");
        var watches = await _store.ListAsync(project);
        var prior = watches.SingleOrDefault(w => w.Key == key && w.Version == version);
        Revision.Check(expected, prior?.Revision ?? INITIAL_REVISION);
        if (prior?.Rule == rule)
            return prior;
        if (prior == null && watches.Length >= MAX_WATCHES)
            throw new Rejection("invalid_request");
        var metric = (await _catalog.ListAsync(project, false, key: key, version: version))
            .SingleOrDefault() ?? throw new Rejection("not_found");
        if (rule.Enabled && (metric.Aggregation == MetricDefinition.PERCENT_OF_TOTAL ||
            (await _data.GetAsync(project, metric.Schema.Id)).Archived))
            throw new Rejection("invalid_request");
        rule.Validate(metric.Goal);
        var watch = new AlertWatch(metric.Id, key, version, metric.Name, metric.Unit, rule, expected + 1,
            State: rule.Enabled ? "waiting" : "disabled");
        var now = _clock.Now;
        if (prior?.Since != null)
            await _store.SaveAsync(project, prior, new(now, "retired", new(Guid.Parse(scope.Actor)),
                null, prior), null);
        await _store.SaveAsync(project, watch, new(now, "configured", new(Guid.Parse(scope.Actor)),
            null, watch), rule.Enabled ? now : null);
        await _registry.AuditAsync(project, scope.Actor, "alerts.configure", key.Value, "ok", scope.Channel);
        return watch;
    }, false, token);

    /// <inheritdoc/>
    public Task<AlertWatch> ChangeAsync(Actor actor, ProjectId project, MetricKey key, int version,
        AlertAction action, long expected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        var watch = await FindAsync(project, key, version);
        Revision.Check(expected, watch.Revision);
        var next = watch.Change(action);
        if (action.Assignee != null && !await _directory.EligibleAsync(project, action.Assignee))
            throw new Rejection("invalid_request");
        var now = _clock.Now;
        await _store.SaveAsync(project, next, new(now, action.Action, new(Guid.Parse(scope.Actor)),
            action.Comment?.Trim(), next), now);
        return next;
    }, false, token);

    /// <inheritdoc/>
    public Task<AlertEvent[]> HistoryAsync(Actor actor, ProjectId project, MetricKey key, int version,
        int offset, int limit, CancellationToken token) => _work.RunAsync(async () =>
    {
        await AuthorizeAsync(actor, project, false);
        if (offset < 0 || limit is < 1 or > MAX_HISTORY)
            throw new Rejection("invalid_request");
        return await _store.HistoryAsync(project, await FindAsync(project, key, version), offset, limit);
    }, false, token);

    /// <inheritdoc/>
    public Task<AlertWatch[]> CheckAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            await AuthorizeAsync(actor, project, true);
            return await EvaluateAsync(project);
        }, false, token);

    /// <inheritdoc/>
    public async Task ScanAsync(CancellationToken token)
    {
        var projects = await _work.RunAsync(Workload.Alert, _store.DueAsync, false, token);
        List<Exception> failures = [];
        foreach (var (project, dueAt) in projects)
        {
            token.ThrowIfCancellationRequested();
            try
            {
                await _work.RunAsync(Workload.Alert, async () =>
                {
                    var current = await _registry.LoadAsync(project, true);
                    Operations.RecordWork(Operations.QueueLag, Workload.Alert, _clock.Now - dueAt);
                    if (!current.Archived)
                        await EvaluateAsync(project);
                    return true;
                }, false, token);
            }
            catch (Exception failure) when (!token.IsCancellationRequested)
            {
                failures.Add(failure);
            }
        }
        if (failures.Count > 0)
            throw new AggregateException(failures);
    }

    private async Task<AlertWatch[]> EvaluateAsync(ProjectId project)
    {
        var now = _clock.Now;
        var watches = await _store.ListAsync(project);
        var active = watches.Where(w => w.Rule.Enabled).ToArray();
        if (active.Length == 0)
            return watches;
        var metrics = await _catalog.ResolveAsync(project,
            active.Select(w => new MetricBinding(w.Metric, w.Version, [])));
        var definitions = metrics.ToDictionary(m => (m.Id, m.Version));
        var archived = (await _data.ListAsync(project)).Where(d => d.Archived)
            .Select(d => d.Id).ToHashSet();
        bool Archived(AlertWatch w)
        {
            return archived.Contains(definitions[(w.Metric, w.Version)].Schema.Id);
        }

        foreach (var watch in active.Where(Archived))
        {
            var disabled = watch with
            {
                Rule = watch.Rule with
                {
                    Enabled = false
                },
                State = "disabled",
                Since = null,
                Revision = watch.Revision + 1,
                Assignee = null
            };
            await _store.SaveAsync(project, disabled,
                new(now, watch.Since == null ? "disabled" : "retired", null, null, disabled), null);
        }
        active = active.Where(w => !Archived(w)).ToArray();
        var queries = active.Select(w =>
        {
            var metric = definitions[(w.Metric, w.Version)];
            var zone = TimeZoneInfo.FindSystemTimeZoneById(metric.Schema.TimeZone);
            var end = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now, zone));
            var days = w.Rule.WindowDays + Math.Max(w.Rule.Consecutive, w.Rule.Recovery);
            return (metric, new MetricQuery(end.AddDays(-days), end, "day", null,
                ImmutableDictionary<string, string>.Empty));
        }).ToArray();
        var results = await _catalog.ReadPageAsync(queries, now);
        for (var index = 0; index < results.Length; index++)
        {
            var watch = active[index];
            var series = results[index];
            var values = series.Points.ToDictionary(
                p => DateOnly.Parse(p.Date!, CultureInfo.InvariantCulture), p => p.Value);
            var reading = AlertReading.Evaluate(watch.Rule, queries[index].metric.Goal, series.To.AddDays(-1),
                values);
            var next = watch.Observe(reading);
            var kind = watch.Since == null && next.Since != null ? "raised" :
                watch.Since != null && next.Since == null ? "recovered" : null;
            await _store.SaveAsync(project, next, kind == null ? null : new(now, kind, null, null, next),
                now.AddMinutes(SCAN_MINUTES));
        }
        return await _store.ListAsync(project);
    }

    private async Task<AlertWatch> FindAsync(ProjectId project, MetricKey key, int version) =>
        (await _store.ListAsync(project)).SingleOrDefault(w => w.Key == key && w.Version == version)
            ?? throw new Rejection("not_found");

    private async Task<Scope> AuthorizeAsync(Actor actor, ProjectId project, bool write)
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, write, false);
        scope.Demand("admin editor");
        return scope;
    }

    private const int MAX_HISTORY = 200;
    private const int INITIAL_REVISION = 1;
    private const int MAX_WATCHES = 50;
    private const int SCAN_MINUTES = 15;
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly ICatalog _catalog;
    private readonly IAlertStore _store;
    private readonly IQualityStore _directory;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
    private readonly IDataStore _data;
    private readonly IMarkerStore _markers;
}

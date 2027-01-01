using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Applies delivery requirements to local observations under the project lock.
/// </summary>
public sealed class Quality : IQuality
{
    /// <summary>
    /// Connects quality checks to project access and delivery evidence.
    /// </summary>
    /// <param name="work">
    /// Transaction boundary.
    /// </param>
    /// <param name="access">
    /// Project authorization.
    /// </param>
    /// <param name="data">
    /// Dataset schema lookup.
    /// </param>
    /// <param name="store">
    /// Quality records.
    /// </param>
    /// <param name="registry">
    /// Audit trail.
    /// </param>
    /// <param name="clock">
    /// UTC time source.
    /// </param>
    public Quality(IWork work, IAccess access, IDataStore data, IQualityStore store, IRegistry registry,
        IClock clock)
    {
        _work = work;
        _access = access;
        _data = data;
        _store = store;
        _registry = registry;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<DeliveryProgress[]> RulesAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            await AuthorizeAsync(actor, project, false);
            return await _store.ProgressAsync(project);
        }, false, token);

    /// <inheritdoc/>
    public Task<int> ExtendAsync(Actor actor, ProjectId project, DatasetId dataset, DateOnly from,
        long expected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        scope.Demand("admin");
        var schema = await _data.GetAsync(project, dataset);
        var evidence = await _store.EvidenceAsync(schema, from, from);
        if (schema.Archived || evidence?.FirstPeriod is not { } first)
            throw new Rejection("invalid_request");
        Revision.Check(expected, evidence.Schedule.Revision);
        var periods = evidence.Schedule.Rule.History(from, first);
        if (!periods.IsEmpty)
        {
            await _store.ExtendAsync(schema, periods);
            await _registry.AuditAsync(project, scope.Actor, "quality.extend", dataset.ToString(),
                "ok", scope.Channel);
        }
        return periods.Length;
    }, false, token);

    /// <inheritdoc/>
    public Task<DeliverySchedule> ConfigureAsync(Actor actor, ProjectId project, DatasetId dataset,
        DeliveryRule rule, long expected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        scope.Demand("admin");
        var schema = await _data.GetAsync(project, dataset);
        rule.Validate(schema);
        var previous = (await _store.RulesAsync(project)).SingleOrDefault(x => x.Dataset == dataset);
        Revision.Check(expected, previous?.Revision ?? INITIAL_REVISION);
        if (previous != null && previous.Rule with
        {
            Groups = rule.Groups
        } == rule &&
            previous.Rule.Groups.ToHashSet(StringComparer.Ordinal).SetEquals(rule.Groups))
            return previous;
        var now = _clock.Now;
        var zone = TimeZoneInfo.FindSystemTimeZoneById(schema.TimeZone);
        var latest = rule.Latest(now, zone);
        var result = latest == null ? null : await EvaluateAsync(project, dataset, rule, latest, now);
        var schedule = new DeliverySchedule(dataset, expected + 1, rule, result);
        await _store.ChangedAsync(project, dataset, true);
        foreach (var prior in await _store.OutstandingAsync(project, dataset))
            await _store.RecordAsync(project, prior.Retire(now), "retired",
                new(Guid.Parse(scope.Actor)), null);
        await _store.SaveAsync(project, schedule, latest == null ? null : rule.Next(latest, zone).Due);
        if (result != null)
            await ReconcileAsync(project, schedule, result, now);
        await _registry.AuditAsync(project, scope.Actor, "quality.configure", dataset.ToString(),
            "ok", scope.Channel);
        return schedule;
    }, false, token);

    /// <inheritdoc/>
    public Task<QualityFeed> EventsAsync(Actor actor, ProjectId project, long cursor, int limit,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        if (actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        if (cursor < 0 || limit is < 1 or > MAX_EVENTS)
            throw new Rejection("invalid_request");
        var scope = await _access.EnterAsync(actor, project, false, false);
        scope.Demand(actor.Service ? "monitor" : "admin editor");
        if (scope.Project.Archived || actor.Service && scope.Allowed == null)
            throw new Rejection("forbidden");
        var events = await _store.EventsAsync(scope.ForReports(), cursor, limit + 1);
        var page = events.Take(limit).ToArray();
        return new QualityFeed([.. page], page.LastOrDefault()?.Id ??
            cursor.ToString(System.Globalization.CultureInfo.InvariantCulture), events.Length > limit);
    }, false, token);

    /// <inheritdoc/>
    public async Task ScanAsync(CancellationToken token)
    {
        var projects = await _work.RunAsync(_store.DueAsync, false, token);
        List<Exception> failures = [];
        foreach (var project in projects)
        {
            token.ThrowIfCancellationRequested();
            try
            {
                await _work.RunAsync(async () =>
                {
                    var current = await _registry.LoadAsync(project, true);
                    if (!current.Archived)
                        await CheckProjectAsync(project);
                    return true;
                }, false, token);
            }
            catch (Exception failure) when (!token.IsCancellationRequested)
            {
                // A failed transaction stays due. Continue with unrelated projects.
                failures.Add(failure);
            }
        }
        if (failures.Count != 0)
            throw new AggregateException(failures);
    }

    /// <inheritdoc/>
    public Task<DeliverySchedule[]> CheckAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            await AuthorizeAsync(actor, project, true);
            return await CheckProjectAsync(project);
        }, false, token);

    /// <inheritdoc/>
    public Task<QualityIssue[]> IssuesAsync(Actor actor, ProjectId project, bool closed, int offset,
        int limit, CancellationToken token) => _work.RunAsync(async () =>
    {
        await AuthorizeAsync(actor, project, false);
        return await _store.IssuesAsync(project, closed, offset, limit);
    }, false, token);

    /// <inheritdoc/>
    public Task<QualityIssue> FindAsync(Actor actor, ProjectId project, QualityIssueId id,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        await AuthorizeAsync(actor, project, false);
        return await _store.FindAsync(project, id);
    }, false, token);

    /// <inheritdoc/>
    public Task<QualityHistory[]> HistoryAsync(Actor actor, ProjectId project, QualityIssueId id,
        int offset, int limit, CancellationToken token) => _work.RunAsync(async () =>
    {
        await AuthorizeAsync(actor, project, false);
        await _store.FindAsync(project, id);
        return await _store.HistoryAsync(project, id, offset, limit);
    }, false, token);

    /// <inheritdoc/>
    public Task<QualityIssue> ChangeAsync(Actor actor, ProjectId project, QualityIssueId id,
        IssueChange input, long expected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        var issue = await _store.FindAsync(project, id);
        var next = issue.Change(input, expected, _clock.Now);
        if (input.Assignee != null && !await _store.EligibleAsync(project, input.Assignee))
            throw new Rejection("invalid_members");
        await _store.RecordAsync(project, next, input.Action, new(Guid.Parse(scope.Actor)), input.Comment);
        await _registry.AuditAsync(project, scope.Actor, "quality." + input.Action, id.ToString(),
            "ok", scope.Channel);
        return next;
    }, false, token);

    private async Task<DeliverySchedule[]> CheckProjectAsync(ProjectId project)
    {
        var schedules = await _store.RulesAsync(project);
        var now = _clock.Now;
        for (var index = 0; index < schedules.Length; index++)
        {
            var schedule = schedules[index];
            if (schedule.Latest == null)
                continue;
            var schema = await _data.GetAsync(project, schedule.Dataset);
            if (schema.Archived)
                continue;
            var zone = TimeZoneInfo.FindSystemTimeZoneById(schema.TimeZone);
            var rule = schedule.Rule;
            var current = schedule.Latest.Window;
            var periods = (await _store.ChangedAsync(project, schedule.Dataset, false)).ToHashSet();
            periods.Add(current.Start);
            var next = rule.Next(current, zone);
            for (var count = 0; next.Due <= now && count < CATCH_UP_LIMIT; count++)
            {
                current = next;
                periods.Add(current.Start);
                next = rule.Next(current, zone);
            }
            foreach (var start in periods.Order())
            {
                var evidence = await EvaluateAsync(project, schedule.Dataset, rule,
                    rule.Window(start, zone), now);
                await ReconcileAsync(project, schedule, evidence, now);
                if (start == current.Start)
                    schedule = schedule with
                    {
                        Latest = evidence
                    };
            }
            schedules[index] = schedule;
            await _store.SaveAsync(project, schedule, next.Due);
        }
        return schedules;
    }

    private async Task ReconcileAsync(ProjectId project, DeliverySchedule schedule,
        DeliveryAssessment evidence, DateTime now)
    {
        var prior = await _store.CurrentAsync(project, schedule.Dataset, schedule.Revision,
            evidence.Window.Start);
        var next = QualityIssue.Reconcile(schedule, evidence, prior, now);
        if (next == null || next == prior)
            return;
        var kind = prior == null ? "opened" : next.State == "resolved" ? "resolved" :
            prior.State == "resolved" ? "reopened" : "updated";
        await _store.RecordAsync(project, next, kind, null, null);
    }

    private async Task<DeliveryAssessment> EvaluateAsync(ProjectId project, DatasetId dataset,
        DeliveryRule rule, ReportingWindow window, DateTime now) =>
        rule.Assess(window, await _store.CoverageAsync(project, dataset, rule, window), now);

    private async Task<Scope> AuthorizeAsync(Actor actor, ProjectId project, bool write)
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, write, false);
        scope.Demand("admin editor");
        return scope;
    }

    private const int MAX_EVENTS = 200;
    private const int CATCH_UP_LIMIT = 14;
    private const int INITIAL_REVISION = 1;
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IDataStore _data;
    private readonly IQualityStore _store;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
}

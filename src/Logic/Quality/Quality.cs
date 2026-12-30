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
    public Task<DeliverySchedule[]> RulesAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            await AuthorizeAsync(actor, project, false);
            return await _store.RulesAsync(project);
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
        var now = _clock.Now;
        var zone = TimeZoneInfo.FindSystemTimeZoneById(schema.TimeZone);
        var latest = rule.Latest(now, zone);
        var result = latest == null ? null : await EvaluateAsync(project, dataset, rule, latest, now);
        var schedule = new DeliverySchedule(dataset, expected + 1, rule, result);
        await _store.SaveAsync(project, schedule);
        await _registry.AuditAsync(project, scope.Actor, "quality.configure", dataset.ToString(),
            "ok", scope.Channel);
        return schedule;
    }, false, token);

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

    private const int INITIAL_REVISION = 1;
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IDataStore _data;
    private readonly IQualityStore _store;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
}

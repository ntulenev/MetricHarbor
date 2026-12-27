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
    /// Work dependency.
    /// </param>
    /// <param name="access">
    /// Access dependency.
    /// </param>
    /// <param name="catalog">
    /// Catalog dependency.
    /// </param>
    /// <param name="registry">
    /// Registry dependency.
    /// </param>
    /// <param name="store">
    /// Data Store dependency.
    /// </param>
    /// <param name="clock">
    /// Clock dependency.
    /// </param>
    public Metrics(IWork work, IAccess access, ICatalog catalog, IRegistry registry, IDataStore store, IClock clock)
    {
        _work = work;
        _access = access;
        _catalog = catalog;
        _registry = registry;
        _store = store;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<MetricDefinition[]> ListAsync(Actor actor, ProjectId project, CancellationToken token)
    => _work.RunAsync(() => VisibleAsync(actor, project), false, token);

    /// <inheritdoc/>
    public Task<MetricDefinition> SaveAsync(Actor actor, ProjectId project, Calculation input, long expected, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, true, false);
        s.Demand("admin editor");
        var schema = await _store.GetAsync(project, input.DatasetId);
        var old = (await _catalog.ListAsync(project, false)).FirstOrDefault(m => m.Key == input.Key);
        if (expected == 0 && old != null)
            throw new Rejection("duplicate_key");
        Revision.Check(expected, old?.Version ?? 0);
        var metric = new MetricDefinition(old?.Id ?? new(Guid.NewGuid()), input.Key, input.Name, input.Description, input.Owner, schema, input.ValueField, input.Aggregation, input.Unit, input.Precision, input.Dimensions, (old?.Version ?? 0) + 1, input.FreshnessHours);
        await _catalog.SaveAsync(metric);
        await _registry.AuditAsync(project, s.Actor, "metric.save", metric.Id.ToString(), "ok", s.Channel);
        return metric;
    }, false, token);

    /// <inheritdoc/>
    public Task<Series> QueryAsync(Actor actor, ProjectId project, MetricKey key, int? version, MetricQuery query, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var metric = (await VisibleAsync(actor, project)).FirstOrDefault(m => m.Key == key && (version == null || m.Version == version)) ?? throw new Rejection("not_found");
        return await _catalog.QueryAsync(metric, query, _clock.Now);
    }, false, token);
    private async Task<MetricDefinition[]> VisibleAsync(Actor actor, ProjectId project)
    {
        var scope = await _access.EnterAsync(actor, project, false, false);
        scope.Demand("admin editor viewer");
        var published = scope.Role == "viewer" || actor.Channel == "client";
        return (await _catalog.ListAsync(project, published)).Where(m => scope.Allowed == null || scope.Allowed.Value.Contains(m.Schema.Id)).ToArray();
    }
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly ICatalog _catalog;
    private readonly IRegistry _registry;
    private readonly IDataStore _store;
    private readonly IClock _clock;
}

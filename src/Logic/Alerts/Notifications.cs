using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Serializes subscription changes and leases without holding a transaction during delivery.
/// </summary>
public sealed class Notifications : INotifications
{
    /// <summary>
    /// Creates a dispatcher for the approved routes.
    /// </summary>
    /// <param name="work">
    /// Transaction coordinator.
    /// </param>
    /// <param name="access">
    /// Access policy.
    /// </param>
    /// <param name="registry">
    /// Project locks.
    /// </param>
    /// <param name="store">
    /// Delivery state.
    /// </param>
    /// <param name="transport">
    /// Configured transport.
    /// </param>
    /// <param name="clock">
    /// UTC clock.
    /// </param>
    public Notifications(IWork work, IAccess access, IRegistry registry, IAlertSubscriptions store,
        IAlertDelivery transport, IClock clock)
    {
        _work = work;
        _access = access;
        _registry = registry;
        _store = store;
        _transport = transport;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<AlertChannel[]> ListAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            await AuthorizeAsync(actor, project, false);
            var results = new List<AlertChannel>();
            foreach (var route in _transport.Routes().Where(r => r.Project == project))
                results.Add(await _store.ReadAsync(project, route.Alias, route.Kind));
            return results.ToArray();
        }, false, token);

    /// <inheritdoc/>
    public Task<AlertChannel> UpdateAsync(Actor actor, ProjectId project, string alias,
        AlertSubscription input, long expected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeAsync(actor, project, true);
        var route = _transport.Routes().SingleOrDefault(r => r.Project == project && r.Alias == alias)
            ?? throw new Rejection("not_found");
        var current = await _store.ReadAsync(project, route.Alias, route.Kind);
        Revision.Check(expected, current.Revision);
        input.Validate();
        if (input != current.Subscription)
        {
            await _store.SaveAsync(project, current with
            {
                Subscription = input,
                Revision = expected + 1
            });
            await _registry.AuditAsync(project, scope.Actor, "alerts.subscribe", alias, "ok", scope.Channel);
        }
        return await _store.ReadAsync(project, route.Alias, route.Kind);
    }, false, token);

    /// <inheritdoc/>
    public async Task DispatchAsync(CancellationToken token)
    {
        List<Exception> failures = [];
        foreach (var route in _transport.Routes())
        {
            token.ThrowIfCancellationRequested();
            try
            {
                var batch = await _work.RunAsync(async () =>
                {
                    if ((await _registry.LoadAsync(route.Project, true)).Archived)
                        return null;
                    var channel = await _store.ReadAsync(route.Project, route.Alias, route.Kind);
                    return await _store.LeaseAsync(route.Project, channel, _clock.Now);
                }, false, token);
                if (batch == null)
                    continue;
                await _transport.SendAsync(batch, token);
                await _work.RunAsync(async () =>
                {
                    await _store.CompleteAsync(batch, _clock.Now);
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

    private async Task<Scope> AuthorizeAsync(Actor actor, ProjectId project, bool write)
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, write, false);
        scope.Demand("admin");
        return scope;
    }

    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IRegistry _registry;
    private readonly IAlertSubscriptions _store;
    private readonly IAlertDelivery _transport;
    private readonly IClock _clock;
}

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Requires a local administrator to manage the service directory.
/// </summary>
public sealed class Integrations : IIntegrations
{
    /// <summary>
    /// Connects the integrations dependencies.
    /// </summary>
    /// <param name="work">
    /// Work dependency.
    /// </param>
    /// <param name="access">
    /// Access dependency.
    /// </param>
    /// <param name="registry">
    /// Registry dependency.
    /// </param>
    /// <param name="grants">
    /// Grant Store dependency.
    /// </param>
    /// <param name="store">
    /// Data Store dependency.
    /// </param>
    /// <param name="clock">
    /// Clock dependency.
    /// </param>
    public Integrations(IWork work, IAccess access, IRegistry registry, IGrantStore grants, IDataStore store, IClock clock)
    {
        _work = work;
        _access = access;
        _registry = registry;
        _grants = grants;
        _store = store;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<IntegrationGrant[]> ListAsync(Actor actor, ProjectId project, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        (await _access.EnterAsync(actor, project, false, false)).Demand("admin");
        return await _grants.ListAsync(project);
    }, false, token);

    /// <inheritdoc/>
    public Task<IntegrationGrant> SaveAsync(Actor actor, ProjectId project, IntegrationGrant? input, IntegrationId id, long expected, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, true, false);
        s.Demand("admin");
        var grant = input ?? ((await _grants.ListAsync(project)).SingleOrDefault(g => g.Id == id) ?? throw new Rejection("not_found")).Revoke(expected);
        if (input != null)
        {
            if (input.ProjectId != project || input.Id != id || input.Revision != 1)
                throw new Rejection("invalid_request");
            input.Validate(_clock.Now);
            grant = grant with
            {
                Author = new(Guid.Parse(s.Actor))
            };
            foreach (var dataset in input.Datasets)
                if ((await _store.GetAsync(project, dataset)).Archived)
                    throw new Rejection("archived");
        }
        await _grants.SaveAsync(grant, new(Guid.Parse(s.Actor)));
        await _registry.AuditAsync(project, s.Actor, input == null ? "grant.revoke" : "grant.issue", grant.Id.ToString(), "ok", s.Channel);
        return grant;
    }, false, token);

    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IRegistry _registry;
    private readonly IGrantStore _grants;
    private readonly IDataStore _store;
    private readonly IClock _clock;
}

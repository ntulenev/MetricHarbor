using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Authorizes requests against current membership inside a transaction.
/// </summary>
public sealed class Access : IAccess
{
    /// <summary>
    /// Connects the access dependencies.
    /// </summary>
    /// <param name="registry">
    /// Loads project state and records authorized operations.
    /// </param>
    /// <param name="bootstrap">
    /// Matches the configured first administrator and installation policy.
    /// </param>
    /// <param name="grants">
    /// Current service bindings.
    /// </param>
    /// <param name="clock">
    /// Current time for expiration checks.
    /// </param>
    public Access(IRegistry registry, IBootstrap bootstrap, IGrantStore grants, IClock clock)
    {
        _registry = registry;
        _grants = grants;
        _clock = clock;
        _bootstrap = bootstrap;
    }

    /// <inheritdoc/>
    public Task<Account> AccountAsync(Actor actor)
    => actor == Actor.Visitor ? throw new Rejection("forbidden") : _registry.IdentifyAsync(actor,
        _bootstrap.Matches(actor));

    /// <inheritdoc/>
    public async Task<Scope> EnterAsync(Actor actor, ProjectId project, bool write, bool management)
    {
        if (actor == Actor.Visitor)
        {
            if (write || management || !_bootstrap.SharingAllowed)
                throw new Rejection("not_found");
            var shared = await _registry.LoadSharedAsync(project);
            if (!shared.AnonymousViewer || shared.Archived)
                throw new Rejection("not_found");
            return new(shared, "viewer", actor.Name, actor.Channel);
        }
        if (actor.Service)
        {
            var current = await _registry.LoadAsync(project, write);
            if (current.Archived)
                throw new Rejection("forbidden");
            var grants = await _grants.ListAsync(project, activeSubject: actor.Subject);
            var grant = grants.SingleOrDefault(g => g.Subject == actor.Subject && !g.Revoked)
                ?? throw new Rejection("not_found");
            grant.Validate(_clock.Now);
            await _grants.TouchAsync(grant);
            return new(current, grant.Profile, grant.Id.ToString(), actor.Channel, grant.Datasets);
        }
        var snapshot = write || management ? null : await _registry.SnapshotAsync(actor, project);
        var (account, state) = snapshot ??
            (await AccountAsync(actor), await _registry.LoadAsync(project, write));
        if (account.Blocked)
            throw new Rejection("forbidden");
        var role = state.Role(account.Id);
        if (management && account.Portal)
            role = "portal";
        if (actor.Channel == "demo" && (role != "viewer" || state.Archived || write))
            throw new Rejection("forbidden");
        if (role == null)
            throw new Rejection("not_found");
        if (state.Archived && role != "portal" && write)
            throw new Rejection("archived");
        return new(state, role, account.Id.ToString(), actor.Channel);
    }

    private readonly IGrantStore _grants;
    private readonly IClock _clock;
    private readonly IRegistry _registry;
    private readonly IBootstrap _bootstrap;
}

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
    public async Task<ReportScope> ReportAsync(Actor actor, ProjectId project)
    {
        if (actor != Actor.Visitor && !actor.Service &&
            await _registry.MembershipAsync(actor, project) is { } member)
        {
            var role = RequireRole(actor, member.Role, member.Blocked, member.Archived, false);
            return new(project, role, actor.Channel, null, null);
        }
        var scope = await EnterAsync(actor, project, false, false);
        var reports = scope.ForReports();
        if (actor == Actor.Visitor)
            reports = reports with
            {
                Approvals = [.. await _registry.ApprovalsAsync(scope.Project.Id)]
            };
        return reports;
    }

    /// <inheritdoc/>
    public async Task<UserId> ReadMemberAsync(Actor actor, ProjectId project)
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        if (await _registry.MembershipAsync(actor, project) is { } member)
        {
            var role = RequireRole(actor, member.Role, member.Blocked, member.Archived, false);
            if (member.Archived || role is not ("admin" or "editor" or "viewer"))
                throw new Rejection("forbidden");
            return member.User;
        }

        // Keep registration and project integrity checks for a missing snapshot row.
        var scope = await EnterAsync(actor, project, false, false);
        scope.Demand("admin editor viewer");
        if (scope.Allowed != null || scope.Project.Archived)
            throw new Rejection("forbidden");
        return new(Guid.Parse(scope.Actor));
    }

    /// <inheritdoc/>
    public async Task<Scope> EnterAsync(Actor actor, ProjectId project, bool write, bool management)
    {
        if (actor == Actor.Visitor)
        {
            if (write || management || !_bootstrap.SharingAllowed)
                throw new Rejection("not_found");
            var shared = await _registry.LoadSharedAsync(project);
            if (!shared.AnonymousViewer || shared.Archived || shared.PublicAddress != project)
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
            if ((grant.Profile == "author") != (actor.Channel == "author"))
                throw new Rejection("forbidden");
            await _grants.TouchAsync(grant);
            return new(current, grant.Profile, grant.Id.ToString(), actor.Channel, grant.Datasets);
        }
        var account = await AccountAsync(actor);
        var state = await _registry.LoadAsync(project, write);
        var assigned = management && account.Portal ? "portal" : state.Role(account.Id);
        var role = RequireRole(actor, assigned, account.Blocked, state.Archived, write);
        return new(state, role, account.Id.ToString(), actor.Channel);
    }

    private static string RequireRole(Actor actor, string? role, bool blocked, bool archived, bool write)
    {
        if (blocked)
            throw new Rejection("forbidden");
        if (actor.Channel == "demo" && (role != "viewer" || archived || write))
            throw new Rejection("forbidden");
        if (role == null)
            throw new Rejection("not_found");
        if (archived && role != "portal" && write)
            throw new Rejection("archived");
        return role;
    }

    private readonly IGrantStore _grants;
    private readonly IClock _clock;
    private readonly IRegistry _registry;
    private readonly IBootstrap _bootstrap;
}

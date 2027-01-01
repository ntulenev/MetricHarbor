using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Manages the project directory and administrator assignments.
/// </summary>
public sealed class DirectoryService : IDirectoryService
{
    /// <summary>
    /// Connects the directory service dependencies.
    /// </summary>
    /// <param name="registry">
    /// Loads project state and records authorized operations.
    /// </param>
    /// <param name="work">
    /// Runs this use case and its audit event in one transaction.
    /// </param>
    /// <param name="access">
    /// Resolves the caller's current project permissions.
    /// </param>
    /// <param name="bootstrap">
    /// Installation sharing policy.
    /// </param>
    /// <param name="boards">
    /// Current dashboard publications.
    /// </param>
    /// <param name="reviews">
    /// Review approvals affected by changes to the project.
    /// </param>
    public DirectoryService(IRegistry registry, IWork work, IAccess access, IBootstrap bootstrap,
        IBoardStore boards, IReviewGuard reviews)
    {
        _reviews = reviews;
        _registry = registry;
        _work = work;
        _access = access;
        _bootstrap = bootstrap;
        _boards = boards;
    }

    /// <inheritdoc/>
    public Task<Account> MeAsync(Actor actor, CancellationToken token)
    => _work.RunAsync(() => _access.AccountAsync(actor), false, token);

    /// <inheritdoc/>
    public Task<ProjectInfo[]> PortfolioAsync(Actor actor, int offset, int limit, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var account = await _access.AccountAsync(actor);
        return await _registry.ListAsync(account with
        {
            Portal = false
        }, offset, limit);
    }, false, token);

    /// <inheritdoc/>
    public Task<ProjectInfo[]> ListAsync(Actor actor, CancellationToken token,
        int offset = 0, int? limit = null, ProjectId? project = null, ProjectSlug? slug = null)
    => _work.RunAsync(async () => await _registry.ListAsync(await _access.AccountAsync(actor), offset,
        limit, project, slug), false, token);

    /// <inheritdoc/>
    public Task<Account[]> UsersAsync(Actor actor, ProjectId? project, CancellationToken token,
        UserId? lookup = null)
    => _work.RunAsync(async () =>
    {
        if (project == null)
        {
            await PortalAsync(actor);
            return await _registry.UsersAsync();
        }
        var scope = await _access.EnterAsync(actor, project, false, true);
        scope.Demand("admin portal");
        var users = await _registry.UsersAsync();
        return lookup == null
            ? users.Where(u => scope.Project.Role(u.Id) != null).ToArray()
            : users.Where(u => u.Id == lookup && !u.Blocked).ToArray();
    }, false, token);

    /// <inheritdoc/>
    public Task<Account> BlockAsync(Actor actor, UserId user, bool blocked, long expected,
        CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var admin = await PortalAsync(actor);
        var target = (await _registry.UsersAsync()).SingleOrDefault(a => a.Id == user) ??
            throw new Rejection("not_found");
        if (target.Portal)
            throw new Rejection("forbidden");
        foreach (var p in (await _registry.ListAsync(admin)).OrderBy(p => p.Id.Value))
        {
            var state = await _registry.LoadAsync(p.Id, true);
            if (state.Role(user) == null)
                continue;
            if (blocked && state.Role(user) == "admin")
            {
                await _registry.SaveAsync(state.SuspendAdministrator(user));
                await _reviews.InvalidateAsync(p.Id, admin.Id.ToString(), actor.Channel);
            }
            await _registry.AuditAsync(p.Id, admin.Id.ToString(), blocked ? "block" : "unblock",
                user.ToString(), "ok", actor.Channel);
        }
        await _registry.BlockAsync(user, blocked, expected, admin.Id, actor.Channel);
        return target with
        {
            Blocked = blocked,
            Revision = expected + 1
        };
    }, true, token);

    /// <inheritdoc/>
    public Task<Project> CreateAsync(Actor actor, ProjectSlug slug, string name, UserId admin,
        CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var account = await PortalAsync(actor);
        await ActiveAsync(admin);
        var state = Project.Create(slug, name, admin);
        await _registry.SaveAsync(state);
        await _registry.AuditAsync(state.Id, account.Id.ToString(), "create", admin.ToString(), "ok",
            actor.Channel);
        return state;
    }, false, token);

    /// <inheritdoc/>
    public Task<Project> ChangeAsync(Actor actor, ProjectId project, UserId? user, string? role, string? name,
        bool? archived, long expected, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, true, user == null);
        s.Demand(user == null ? "portal" : "admin");
        if (user != null && role != null)
            await ActiveAsync(user);
        var p = s.Project;
        var updated = user != null ? p.Assign(user, role, expected) : p.Configure(name ?? p.Name, archived ??
            p.Archived, expected);
        await _registry.SaveAsync(updated);
        if (updated.Archived || user != null && p.Role(user) == "admin" && role != "admin")
            await _reviews.InvalidateAsync(project, s.Actor, actor.Channel);
        await _registry.AuditAsync(project, s.Actor, user != null ? "role." + (role ?? "remove") :
            archived == null ? "rename" : archived.Value ? "archive" : "restore", user?.ToString() ??
            (name == null ? project.ToString() : $"{p.Name} → {updated.Name}"), "ok", actor.Channel);
        return updated;
    }, false, token);

    /// <inheritdoc/>
    public Task<long> HandoverAsync(Actor actor, ProjectId project, UserId outgoing, UserId replacement,
        long expected, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var account = await PortalAsync(actor);
        if (account.Id == replacement)
            throw new Rejection("forbidden");
        await ActiveAsync(replacement);
        var state = await _registry.LoadAsync(project, true);
        var next = state.Handover(outgoing, replacement, expected);
        await _registry.SaveAsync(next);
        await _reviews.InvalidateAsync(project, account.Id.ToString(), actor.Channel);
        await _registry.AuditAsync(project, account.Id.ToString(), "admin.transfer",
            $"{outgoing} to {replacement}", "ok", actor.Channel);
        return next.Revision;
    }, false, token);

    /// <inheritdoc/>
    public Task<string> PublicNameAsync(ProjectId project, CancellationToken token)
    => _work.RunAsync(async () => (await _access.EnterAsync(Actor.Visitor, project, false,
        false)).Project.Name, false, token);

    /// <inheritdoc/>
    public Task<Project> SetAnonymousViewerAsync(Actor actor, ProjectId project, bool enabled, long expected,
        CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var scope = await _access.EnterAsync(actor, project, true, !enabled);
        scope.Demand(enabled ? "admin" : "admin portal");
        if (enabled)
            throw new Rejection("public_approval_required");
        var updated = scope.Project.Withdraw(expected);
        await _registry.SaveAsync(updated);
        await _registry.AuditAsync(project, scope.Actor, "viewer.disable",
            project.ToString(), "ok", actor.Channel);
        return updated;
    }, false, token);

    /// <inheritdoc/>
    public Task<Project> MembersAsync(Actor actor, ProjectId project, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var scope = await _access.EnterAsync(actor, project, false, true);
        scope.Demand("admin portal");
        return scope.Project;
    }, false, token);

    /// <inheritdoc/>
    public Task<AuditEntry[]> AuditAsync(Actor actor, ProjectId project, CancellationToken token, int cursor =
        0, int limit = 50, string search = "",
        DateOnly? from = null, DateOnly? to = null)
    => _work.RunAsync(async () =>
    {
        (await _access.EnterAsync(actor, project, false, false)).Demand("admin");
        if (from >= to)
            throw new Rejection("invalid_request");
        return await _registry.HistoryAsync(project, cursor, limit, search, from, to);
    }, false, token);
    /// <inheritdoc/>
    public Task<ProjectSettings> SettingsAsync(Actor actor, ProjectId project, ProjectPreferences? value,
        long expected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await _access.EnterAsync(actor, project, value != null, true);
        scope.Demand("portal admin");
        var current = scope.Project;
        var settings = await _registry.SettingsAsync(current);
        var member = current.Role(new UserId(Guid.Parse(scope.Actor))) != null;
        ProjectSettings Visible(ProjectSettings state)
        {
            return member ? state : state with
            {
                Links = [],
                Preferences = state.Preferences with
                {
                    Landing = string.Empty
                }
            };
        }

        if (value == null)
            return Visible(settings);
        if (!member)
        {
            if (!string.IsNullOrEmpty(value.Landing))
                throw new Rejection("forbidden");
            var path = settings.Preferences.Landing;
            value = value with
            {
                Landing = settings.Links.Any(x => x.Path == path) ? path : string.Empty
            };
        }
        value.Validate(settings.Links.Select(l => l.Path));
        var request = scope.Role == "portal" ? null : value.Name == current.Name
            ? settings.Request : Label.Require(value.Name);
        var name = scope.Role == "portal" ? value.Name : current.Name;
        if (current.Archived)
            throw new Rejection("archived");
        var updated = current.Configure(name, false, expected);
        await _registry.SaveAsync(updated);
        await _registry.SaveSettingsAsync(project, value, request);
        if (settings.Preferences.Zone != value.Zone)
            await _reviews.InvalidateAsync(project, scope.Actor, actor.Channel);
        var change = $"{current.Name} → {request ?? updated.Name}";
        await _registry.AuditAsync(project, scope.Actor, request == null ? "settings" : "rename.request",
            change, "ok", actor.Channel);
        return Visible(await _registry.SettingsAsync(updated));
    }, false, token);

    /// <inheritdoc/>
    public Task<PublicReview> SharingAsync(Actor actor, ProjectId project, PublicSelection? selection,
        long expected, bool save, CancellationToken token) => _work.RunAsync(async () =>
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, save, false);
        scope.Demand("admin");
        var state = scope.Project;
        if (selection == null)
        {
            if (save)
                throw new Rejection("invalid_request");
            return new PublicReview(state.Revision, state.PublicAddress,
                [.. await _registry.ApprovalsAsync(project)], []);
        }
        var pins = selection.Publications;
        if (pins.IsDefault || pins.Any(p => p?.Dashboard == null))
            throw new Rejection("invalid_request");
        if (!_bootstrap.SharingAllowed && !pins.IsEmpty)
            throw new Rejection("forbidden");
        var live = await _boards.SelectedAsync(project, pins.Select(p => p.Dashboard));
        var updated = state.Approve(selection, live, expected);
        var visible = live.Select(board => board.ForVisitor(updated.PublicAddress!, pins)).ToArray();
        if (!save)
            return new PublicReview(state.Revision, state.PublicAddress, pins, [.. visible]);
        await _registry.SaveAsync(updated);
        await _registry.ReplaceApprovalsAsync(project, selection, new(Guid.Parse(scope.Actor)));
        foreach (var pin in pins)
            await _registry.AuditAsync(project, scope.Actor, "viewer.approve",
                $"{pin.Dashboard}/revisions/{pin.Revision}", "ok", actor.Channel);
        var action = pins.IsEmpty ? "viewer.disable" : selection.Rotate ? "viewer.rotate" :
            "viewer.replace";
        await _registry.AuditAsync(project, scope.Actor, action, project.ToString(), "ok", actor.Channel);
        return new PublicReview(updated.Revision, updated.PublicAddress, pins, []);
    }, false, token);

    private async Task ActiveAsync(UserId user)
    {
        if (!(await _registry.UsersAsync()).Any(a => a.Id == user && !a.Blocked))
            throw new Rejection("inactive_account");
    }
    private async Task<Account> PortalAsync(Actor actor)
    {
        var account = await _access.AccountAsync(actor);
        return account.Portal ? account : throw new Rejection("forbidden");
    }
    private readonly IReviewGuard _reviews;
    private readonly IRegistry _registry;
    private readonly IWork _work;
    private readonly IBoardStore _boards;
    private readonly IBootstrap _bootstrap;
    private readonly IAccess _access;
}

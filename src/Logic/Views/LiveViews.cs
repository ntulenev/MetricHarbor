using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Coordinates personal and team selections against a single authorized publication.
/// </summary>
public sealed class LiveViews : ILiveViews
{
    /// <summary>
    /// Connects membership, dashboard and view operations to one transaction.
    /// </summary>
    /// <param name="work">
    /// Transaction coordinator.
    /// </param>
    /// <param name="access">
    /// Live membership and account checks.
    /// </param>
    /// <param name="views">
    /// Account preferences.
    /// </param>
    /// <param name="boards">
    /// Authorized dashboard publications.
    /// </param>
    /// <param name="catalog">
    /// Published fields and allowed values.
    /// </param>
    /// <param name="clock">
    /// Current UTC time.
    /// </param>
    /// <param name="registry">
    /// Project audit history for shared changes.
    /// </param>
    /// <param name="reviews">
    /// Schedules pinned to team selections.
    /// </param>
    public LiveViews(IWork work, IAccess access, IViewStore views, IBoardStore boards,
        ICatalog catalog, IClock clock, IRegistry registry, IReviewStore reviews)
    {
        _work = work;
        _access = access;
        _views = views;
        _boards = boards;
        _catalog = catalog;
        _clock = clock;
        _registry = registry;
        _reviews = reviews;
    }

    /// <inheritdoc/>
    public Task<LiveView[]> ListAsync(Actor actor, ProjectId project, DashboardId dashboard,
        bool defaultsOnly, CancellationToken token) => _work.RunAsync(async () =>
    {
        var owner = await _access.ReadMemberAsync(actor, project);
        if (!await _boards.PublishedAsync(project, [dashboard]))
            throw new Rejection("not_found");
        var views = await _views.ListAsync(project, owner, dashboard, defaultsOnly);
        return views.Select(Resolve).ToArray();
    }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<LiveView> OpenAsync(Actor actor, ProjectId project, ViewId id, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            var owner = await _access.ReadMemberAsync(actor, project);
            var view = Resolve(await FindAsync(project, owner, id));
            await CheckAsync(project, view);
            return view;
        }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<LiveView> SaveAsync(Actor actor, ProjectId project, ViewId? id, ViewInput input,
        long? expected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeWriteAsync(actor, project);
        if (input.Team)
            scope.Demand("admin editor");
        if (input.Dashboard == null || input.Selection == null || input.Page == null)
            throw new Rejection("invalid_request");
        var owner = Owner(scope);
        if (id != null)
        {
            var current = await FindAsync(project, owner, id);
            Revision.Check(expected ?? throw new Rejection("missing_revision"), current.Revision);
            if (current.Dashboard != input.Dashboard || current.Team != input.Team)
                throw new Rejection("invalid_request");
        }
        else
        {
            var visible = await _views.ListAsync(project, owner, input.Dashboard, defaultsOnly: false);
            LiveView.RequireCapacity(visible, input.Team);
        }
        var next = Resolve(new(id ?? new ViewId(Guid.NewGuid()), input.Dashboard, input.Page,
            Label.Require(input.Name), input.Team, input.Default, (expected ?? 0) + 1,
            input.Publication, input.Selection));
        await CheckAsync(project, next);
        if (next.Team && id != null)
            await SuspendAsync(project, id, scope, "view changed");
        await _views.SaveAsync(project, owner, next);
        if (next.Team)
            await _registry.AuditAsync(project, scope.Actor, id == null ? "views.share" : "views.edit",
                next.Id.ToString(), "ok", scope.Channel);
        return next;
    }, false, token);

    /// <inheritdoc/>
    public Task<LiveView> RemoveAsync(Actor actor, ProjectId project, ViewId id, long expected,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeWriteAsync(actor, project);
        var current = await FindAsync(project, Owner(scope), id);
        if (current.Team)
            scope.Demand("admin editor");
        Revision.Check(expected, current.Revision);
        if (current.Team)
            await SuspendAsync(project, id, scope, "view deleted");
        await _views.RemoveAsync(project, id);
        if (current.Team)
            await _registry.AuditAsync(project, scope.Actor, "views.revoke", id.ToString(), "ok",
                scope.Channel);
        return current;
    }, false, token);

    /// <inheritdoc/>
    public Task<DashboardId[]> FavoritesAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            var owner = await _access.ReadMemberAsync(actor, project);
            return await _views.FavoritesAsync(project, owner);
        }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<DashboardId[]> FavoriteAsync(Actor actor, ProjectId project, DashboardId dashboard,
        bool selected, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorizeWriteAsync(actor, project);
        if (!await _boards.PublishedAsync(project, [dashboard]))
            throw new Rejection("not_found");
        var owner = Owner(scope);
        await _views.FavoriteAsync(project, owner, dashboard, selected);
        return await _views.FavoritesAsync(project, owner);
    }, false, token);

    private async Task SuspendAsync(ProjectId project, ViewId view, Scope scope, string reason)
    {
        var schedule = await _reviews.FindAsync(project, view);
        if (schedule == null)
            return;
        await _reviews.SuspendAsync(project,
            schedule.Pause(reason, reason == "view deleted" ? _clock.Now : null));
        await _registry.AuditAsync(project, scope.Actor, "reviews.schedule", view.ToString(),
            reason, scope.Channel);
    }

    private async Task<Scope> AuthorizeWriteAsync(Actor actor, ProjectId project)
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, true, false);
        scope.Demand("admin editor viewer");
        if (scope.Project.Archived)
            throw new Rejection("forbidden");
        return scope;
    }

    private async Task<LiveView> FindAsync(ProjectId project, UserId owner, ViewId id) =>
        await _views.FindAsync(project, owner, id) ?? throw new Rejection("not_found");

    private async Task CheckAsync(ProjectId project, LiveView view)
    {
        var board = (await _boards.ListAsync(project, true, view.Dashboard)).SingleOrDefault()
            ?? throw new Rejection("not_found");
        view.RequireCurrent(board, await _catalog.PinnedAsync(project, board.Readings()));
    }

    private LiveView Resolve(LiveView view) =>
        view with
        {
            Selection = view.Selection.Resolve(DateOnly.FromDateTime(_clock.Now))
        };

    private static UserId Owner(Scope scope) => new(Guid.Parse(scope.Actor));

    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IViewStore _views;
    private readonly IBoardStore _boards;
    private readonly ICatalog _catalog;
    private readonly IClock _clock;
    private readonly IRegistry _registry;
    private readonly IReviewStore _reviews;
}

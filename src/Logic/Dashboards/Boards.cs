using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Authorizes the designer and published dashboard views.
/// </summary>
public sealed class Boards : IBoards
{
    /// <summary>
    /// Connects the boards dependencies.
    /// </summary>
    /// <param name="work">
    /// Work dependency.
    /// </param>
    /// <param name="access">
    /// Access dependency.
    /// </param>
    /// <param name="store">
    /// Board Store dependency.
    /// </param>
    /// <param name="catalog">
    /// Catalog dependency.
    /// </param>
    /// <param name="registry">
    /// Registry dependency.
    /// </param>
    /// <param name="clock">
    /// Clock dependency.
    /// </param>
    public Boards(IWork work, IAccess access, IBoardStore store, ICatalog catalog, IRegistry registry, IClock clock)
    {
        _work = work;
        _access = access;
        _store = store;
        _catalog = catalog;
        _registry = registry;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<Dashboard[]> ListAsync(
        Actor actor, ProjectId project, bool draft, CancellationToken token, DashboardId? dashboard = null)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, false, false);
        s.Demand(draft ? "admin editor" : "admin editor viewer");
        var boards = await _store.ListAsync(s.Project.Id, !draft, dashboard);
        if (s.Allowed == null)
            return boards;
        var metrics = await _catalog.ListAsync(s.Project.Id, true, dashboard);
        return boards.Where(b => s.CanView(b, metrics)).ToArray();
    }, false, token);

    /// <inheritdoc/>
    public Task<Dashboard> SaveAsync(Actor actor, ProjectId project, DashboardId? id, Design? input, long expected, CancellationToken token, long? audience = null)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, true, false);
        s.Demand("admin editor");
        if (input == null && (s.Project.AnonymousViewer || audience.HasValue))
            Revision.Check(audience ?? throw new Rejection("missing_revision"), s.Project.Revision);
        Dashboard board;
        if (id == null)
        {
            if (input == null || input.Pages.Length != 0)
                throw new Rejection("invalid_request");
            board = new(project, new(Guid.NewGuid()), 1, input, null);
        }
        else
        {
            var old = (await _store.ListAsync(project, false, id)).SingleOrDefault(b => b.Id == id) ?? throw new Rejection("not_found");
            board = old.Advance(expected, input, await _catalog.ListAsync(project, false), _clock.Now);
        }
        await _store.SaveAsync(board);
        await _registry.AuditAsync(project, s.Actor, input == null ? "dashboard.publish" : "dashboard.save", board.Id.ToString(), "ok", s.Channel);
        return board;
    }, false, token);

    /// <inheritdoc/>
    public Task<Series> WidgetAsync(Actor actor, ProjectId project, DashboardId dashboard, WidgetId widget, MetricQuery query, CancellationToken token, long? revision = null, Design? preview = null)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, false, false);
        s.Demand(preview == null ? "admin editor viewer" : "admin editor");
        var board = (await _store.ListAsync(s.Project.Id, preview == null, dashboard)).SingleOrDefault(b => b.Id == dashboard)
            ?? throw new Rejection("not_found");
        var metrics = await _catalog.ListAsync(s.Project.Id, preview == null, preview == null ? dashboard : null);
        if (preview != null)
            board = board.Advance(revision ?? throw new Rejection("missing_revision"), preview, metrics, _clock.Now);
        else if (revision.HasValue)
            Revision.Check(revision.Value, board.Revision);
        if (!s.CanView(board, metrics))
            throw new Rejection("not_found");
        var w = board.Widgets.SingleOrDefault(x => x.Id == widget) ?? throw new Rejection("not_found");
        var m = metrics.Single(x => x.Id == w.MetricId && x.Version == w.MetricVersion);
        s.Demand("admin editor viewer", m.Schema.Id);
        var series = await _catalog.QueryAsync(m, w.Bind(m, query), _clock.Now);
        return series with
        {
            Link = preview == null ? s.LinkTo(dashboard) : null
        };
    }, false, token);

    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IBoardStore _store;
    private readonly ICatalog _catalog;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
}

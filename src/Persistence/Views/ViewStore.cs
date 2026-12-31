using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

using Npgsql;

namespace MetricHarbor.Persistence;

/// <summary>
/// Stores validated live views separately from publication history.
/// </summary>
public sealed class ViewStore : IViewStore
{
    /// <summary>
    /// Uses the current project transaction.
    /// </summary>
    /// <param name="db">
    /// PostgreSQL commands.
    /// </param>
    public ViewStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<LiveView[]> ListAsync(ProjectId project, UserId owner, DashboardId dashboard,
        bool defaultsOnly)
    {
        var scope = defaultsOnly ? """
             where project_id=$1 and dashboard_id=$2 and owner_id=$3 and is_default and not team
             order by page_id
            """ : """
             where project_id=$1 and dashboard_id=$2 and (owner_id=$3 or team)
             order by team, lower(name), id
            """;
        return _db.QueryAsync(PROJECTION + scope, Read, project.Value, dashboard.Value, owner.Value);
    }

    /// <inheritdoc/>
    public async Task<LiveView?> FindAsync(ProjectId project, UserId owner, ViewId id) =>
        (await _db.QueryAsync(PROJECTION + " where project_id=$1 and id=$2 and (owner_id=$3 or team)",
            Read, project.Value, id.Value, owner.Value)).SingleOrDefault();

    /// <inheritdoc/>
    public async Task<LiveView?> TeamAsync(ProjectId project, ViewId id) =>
        (await _db.QueryAsync(PROJECTION + " where project_id=$1 and id=$2 and team",
            Read, project.Value, id.Value)).SingleOrDefault();

    /// <inheritdoc/>
    public async Task SaveAsync(ProjectId project, UserId owner, LiveView view)
    {
        if (view.Default)
            await _db.ExecuteAsync("""
                update live_views set is_default=false, revision=revision+1
                where project_id=$1 and owner_id=$2 and dashboard_id=$3 and page_id=$4
                  and id<>$5 and is_default
                """, project.Value, owner.Value, view.Dashboard.Value, view.Page.Value, view.Id.Value);
        await _db.ExecuteAsync("""
            insert into live_views(project_id,id,owner_id,dashboard_id,page_id,name,team,is_default,
                revision,publication,selection)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
            on conflict(project_id,id) do update set name=excluded.name, is_default=excluded.is_default,
                page_id=excluded.page_id, revision=excluded.revision, publication=excluded.publication,
                selection=excluded.selection
            """, project.Value, view.Id.Value, owner.Value, view.Dashboard.Value, view.Page.Value,
            view.Name, view.Team, view.Default, view.Revision, view.Publication,
            JsonSerializer.Serialize(view.Selection));
    }

    /// <inheritdoc/>
    public Task RemoveAsync(ProjectId project, ViewId id) =>
        _db.ExecuteAsync("delete from live_views where project_id=$1 and id=$2", project.Value, id.Value);

    /// <inheritdoc/>
    public Task<DashboardId[]> FavoritesAsync(ProjectId project, UserId owner) =>
        _db.QueryAsync("""
            select f.dashboard_id from dashboard_favorites f join dashboards d
              on d.project_id=f.project_id and d.id=f.dashboard_id
            where f.project_id=$1 and f.owner_id=$2 and d.published is not null
            order by f.dashboard_id
            """, r => new DashboardId(r.GetGuid(0)), project.Value, owner.Value);

    /// <inheritdoc/>
    public Task FavoriteAsync(ProjectId project, UserId owner, DashboardId dashboard, bool selected) =>
        _db.ExecuteAsync(selected ? """
            insert into dashboard_favorites(project_id,owner_id,dashboard_id)
            values($1,$2,$3) on conflict do nothing
            """ : """
            delete from dashboard_favorites where project_id=$1 and owner_id=$2 and dashboard_id=$3
            """, project.Value, owner.Value, dashboard.Value);

    private static LiveView Read(NpgsqlDataReader row) => new(new(row.GetGuid(0)), new(row.GetGuid(1)),
        new(row.GetGuid(2)), row.GetString(3), row.GetBoolean(4), row.GetBoolean(5), row.GetInt64(6),
        row.GetInt64(7), JsonSerializer.Deserialize<ViewSelection>(row.GetString(8))!);

    private const string PROJECTION = """
        select id,dashboard_id,page_id,name,team,is_default,revision,publication,selection
        from live_views
        """;
    private readonly ISql _db;
}

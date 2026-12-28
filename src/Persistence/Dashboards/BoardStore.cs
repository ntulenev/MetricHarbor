using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Persists independent immutable dashboard snapshots and their metric dependencies.
/// </summary>
public sealed class BoardStore : IBoardStore
{
    /// <summary>
    /// Connects the board store dependencies.
    /// </summary>
    /// <param name="db">
    /// Executes parameterized statements on the current transaction.
    /// </param>
    public BoardStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<Dashboard[]> ListAsync(ProjectId project, bool published, DashboardId? dashboard = null,
        int offset = 0, int? limit = null)
    => _db.QueryAsync("""
        select r.definition,r.dashboard_id,r.revision
        from dashboards d join dashboard_revisions r on r.project_id=d.project_id and r.dashboard_id=d.id
        and r.revision=case when $2 then d.published else d.draft end
        where d.project_id=$1 and ($3::uuid is null or d.id=$3) order by d.id offset $4 limit $5::int
        """, r =>
        {
            var board = Read(r.GetString(0));
            if (board.ProjectId != project || board.Id.Value != r.GetGuid(1) ||
                board.Revision != r.GetInt64(2) || published && board.PublishedAt == null)
                throw new InvalidDataException("Dashboard snapshot does not match its stored revision.");
            return board;
        }, project.Value, published, dashboard?.Value, offset, limit);

    /// <inheritdoc/>
    public async Task SaveAsync(Dashboard state)
    {
        var p = state.ProjectId.Value;
        var id = state.Id.Value;
        var rev = state.Revision;
        if (rev == 1)
            await _db.ExecuteAsync("insert into dashboards values($1,$2,$3,1,null,1)", p, id,
                state.Design.Name);
        else if (await _db.ExecuteAsync("""
            update dashboards set draft=$3,revision=$3,name=$4,published=case when $5 then $3 else published
            end
            where project_id=$1 and id=$2 and revision=$6
            """, p, id, rev, state.Design.Name, state.PublishedAt.HasValue, rev - 1) != 1)
            throw new Rejection("stale_revision");
        await _db.ExecuteAsync("insert into dashboard_revisions values($1,$2,$3,$4::jsonb)", p, id, rev,
            JsonSerializer.Serialize(state));
        foreach (var w in state.Widgets)
            await _db.ExecuteAsync("insert into widget_metrics values($1,$2,$3,$4,$5,$6)", p, id, rev,
                w.Id.Value, w.MetricId.Value, w.MetricVersion);
    }
    private static Dashboard Read(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<Dashboard>(json) ?? throw new InvalidDataException();
        }
        catch (Rejection e) { throw new InvalidDataException("Invalid stored layout.", e); }
    }
    private readonly ISql _db;
}

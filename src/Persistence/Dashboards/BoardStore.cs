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
    public Task<PublishedName[]> NamesAsync(ProjectId project, int offset, int limit)
    => _db.QueryAsync("""
        select d.id,r.definition#>>'{Design,Name}'
        from dashboards d join dashboard_revisions r on r.project_id=d.project_id
        and r.dashboard_id=d.id and r.revision=d.published
        where d.project_id=$1 order by d.id offset $2 limit $3
        """, row => new PublishedName(new(row.GetGuid(0)), row.GetString(1)), project.Value, offset, limit);

    /// <inheritdoc/>
    public async Task<Dashboard?> AppliedAsync(ProjectId project, TemplateId template)
    {
        var ids = await _db.QueryAsync("""
            select d.id from dashboards d join dashboard_revisions r on r.project_id=d.project_id
              and r.dashboard_id=d.id and r.revision=d.draft
            where d.project_id=$1 and r.definition#>>'{Template,Value}'=$2
            """, row => new DashboardId(row.GetGuid(0)), project.Value, template.ToString());
        if (ids.Length == 0)
            return null;
        return (await ListAsync(project, false, ids.Single())).Single();
    }

    /// <inheritdoc/>
    public Task<Dashboard[]> ListAsync(ProjectId project, bool published, DashboardId? dashboard = null,
        int offset = 0, int? limit = null, IReadOnlyCollection<DatasetId>? allowed = null)
    => ReadAsync(project, published, dashboard, offset, limit, allowed, null);

    /// <inheritdoc/>
    public Task<Dashboard[]> SelectedAsync(ProjectId project, IEnumerable<DashboardId> selection) =>
        ReadAsync(project, true, null, 0, null, null, selection);

    private Task<Dashboard[]> ReadAsync(ProjectId project, bool published, DashboardId? dashboard,
        int offset, int? limit, IReadOnlyCollection<DatasetId>? allowed, IEnumerable<DashboardId>? selection)
    => _db.QueryAsync("""
        select r.definition,r.dashboard_id,r.revision
        from dashboards d join dashboard_revisions r on r.project_id=d.project_id and r.dashboard_id=d.id
        and r.revision=case when $2 then d.published else d.draft end
        where d.project_id=$1 and ($3::uuid is null or d.id=$3)
        and ($7::uuid[] is null or d.id=any($7))
        and ($6::uuid[] is null or not exists(
          select from widget_metrics w left join metric_versions v
          on v.project_id=w.project_id and v.metric_id=w.metric_id and v.version=w.version
          where w.project_id=d.project_id and w.dashboard_id=d.id and w.revision=r.revision
          and (v.dataset_id is null or not (v.dataset_id=any($6)))))
        order by d.id offset $4 limit $5::int
        """, r =>
        {
            var board = Read(r.GetString(0));
            if (board.ProjectId != project || board.Id.Value != r.GetGuid(1) ||
                board.Revision != r.GetInt64(2) || published && board.PublishedAt == null)
                throw new InvalidDataException("Dashboard snapshot does not match its stored revision.");
            return board;
        }, project.Value, published, dashboard?.Value, offset, limit,
            allowed?.Select(id => id.Value).ToArray(), selection?.Select(id => id.Value).ToArray());

    /// <inheritdoc/>
    public async Task<DashboardId?> FindPublicationAsync(MetricDefinition metric,
        IReadOnlyCollection<DatasetId>? allowed)
    {
        var ids = await _db.QueryAsync("""
            select d.id from dashboards d
            join widget_metrics pin on pin.project_id=d.project_id and pin.dashboard_id=d.id
              and pin.revision=d.published and pin.metric_id=$2 and pin.version=$3
            where d.project_id=$1 and ($4::uuid[] is null or not exists(
              select from widget_metrics w left join metric_versions v
              on v.project_id=w.project_id and v.metric_id=w.metric_id and v.version=w.version
              where w.project_id=d.project_id and w.dashboard_id=d.id and w.revision=d.published
              and (v.dataset_id is null or not (v.dataset_id=any($4)))))
            order by d.id limit 1
            """, r => new DashboardId(r.GetGuid(0)), metric.Schema.ProjectId.Value, metric.Id.Value,
            metric.Version, allowed?.Select(id => id.Value).ToArray());
        return ids.SingleOrDefault();
    }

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
        foreach (var w in state.Readings())
            await _db.ExecuteAsync("insert into widget_metrics values($1,$2,$3,$4,$5,$6)", p, id, rev,
                w.Id.Value, w.MetricId.Value, w.MetricVersion);
    }
    /// <inheritdoc/>
    public async Task<bool> AdoptedAsync(ProjectId project, DashboardId id)
        => (await _db.QueryAsync("""
            select exists(select from dashboard_proposals where project_id=$1 and dashboard_id=$2)
            """, r => r.GetBoolean(0), project.Value, id.Value)).Single();

    /// <inheritdoc/>
    public Task RecordPublisherAsync(Dashboard state, UserId publisher)
        => _db.ExecuteAsync("""
            insert into proposal_publications(project_id,dashboard_id,revision,publisher,published_at)
            select project_id,dashboard_id,$3,$4,$5 from dashboard_proposals
            where project_id=$1 and dashboard_id=$2
            """, state.ProjectId.Value, state.Id.Value, state.Revision, publisher.Value, state.PublishedAt);

    /// <inheritdoc/>
    public async Task<bool> PublishedAsync(ProjectId project, IReadOnlyCollection<DashboardId> dashboards)
        => (await _db.QueryAsync("""
            select count(*) from dashboards where project_id=$1 and id=any($2::uuid[])
              and published is not null
            """, r => r.GetInt64(0), project.Value, dashboards.Select(id => id.Value).ToArray()))
            .Single() == dashboards.Count;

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

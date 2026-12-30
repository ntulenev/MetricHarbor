using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Persists private proposals inside the project transaction.
/// </summary>
public sealed class ProposalStore : IProposalStore
{
    /// <summary>
    /// Uses the current transaction.
    /// </summary>
    /// <param name="db">
    /// Parameterized database session.
    /// </param>
    public ProposalStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<(MetricDefinition Metric, ProposalSource Source)[]> ResolveAsync(ProjectId project,
        ProposalDefinition input, IReadOnlyCollection<DatasetId> allowed)
    {
        var widgets = input.Requirements();
        var pins = widgets.Select(w => (w.Key, w.Version))
            .Concat(widgets.Select(w => w.RightAxis).OfType<ProposalAxis>().Select(a => (a.Key, a.Version)))
            .Distinct().ToArray();
        return _db.QueryAsync("""
            select v.definition,v.metric_id,v.version,v.dataset_id,v.schema_version,m.code,
                   m.version,d.revision,d.last_changed_at,d.last_imported_at
            from unnest($2::text[], $3::integer[]) pin(code,version)
            join metrics m on m.project_id=$1 and m.code=pin.code
            join metric_versions v on v.project_id=$1 and v.metric_id=m.id and v.version=pin.version
            join datasets d on d.project_id=$1 and d.id=v.dataset_id
            where d.id=any($4::uuid[]) and not (d.definition->>'Archived')::boolean and exists(
                select from widget_metrics w join dashboards b on b.project_id=$1 and b.id=w.dashboard_id
                    and b.published=w.revision
                where w.project_id=$1 and w.metric_id=m.id and w.version=v.version)
            order by m.id,v.version
            """, row =>
        {
            var metric = Catalog.Snapshot(row, project);
            return (metric, new ProposalSource(metric.Id, metric.Version, metric.Schema.Id,
                row.GetInt32(6), row.GetInt64(7), row.IsDBNull(8) ? null : row.GetDateTime(8),
                row.IsDBNull(9) ? null : row.GetDateTime(9)));
        }, project.Value, pins.Select(p => p.Key.Value).ToArray(), pins.Select(p => p.Version).ToArray(),
            allowed.Select(d => d.Value).ToArray());
    }

    /// <inheritdoc/>
    public async Task<DashboardProposal?> FindAsync(ProjectId project, ProposalId id)
        => (await _db.QueryAsync("""
            select definition from dashboard_proposals where project_id=$1 and id=$2
            """, r => JsonSerializer.Deserialize<DashboardProposal>(r.GetString(0))!,
            project.Value, id.Value)).SingleOrDefault();

    /// <inheritdoc/>
    public Task InsertAsync(DashboardProposal proposal)
        => _db.ExecuteAsync("""
            insert into dashboard_proposals(project_id,id,grant_id,submitted_at,definition)
            values($1,$2,$3,$4,$5::jsonb)
            """, proposal.Candidate.ProjectId.Value, proposal.Id.Value, proposal.Grant.Value,
            proposal.Submitted, JsonSerializer.Serialize(proposal));

    /// <inheritdoc/>
    public Task<ProposalSummary[]> ListAsync(ProjectId project, int cursor, int limit)
        => _db.QueryAsync("""
            select p.definition,pub.publisher,pub.revision from dashboard_proposals p
            left join lateral (
                select publisher,revision from proposal_publications
                where project_id=p.project_id and dashboard_id=p.dashboard_id
                order by revision desc limit 1
            ) pub on true
            where p.project_id=$1 order by p.submitted_at desc,p.id offset $2 limit $3
            """, r => JsonSerializer.Deserialize<DashboardProposal>(r.GetString(0))!.Summarize(
                r.IsDBNull(1) ? null : new(r.GetGuid(1)), r.IsDBNull(2) ? null : r.GetInt64(2)),
            project.Value, cursor, limit);

    /// <inheritdoc/>
    public async Task UpdateAsync(DashboardProposal proposal)
    {
        if (await _db.ExecuteAsync("""
            update dashboard_proposals set definition=$3::jsonb,dashboard_id=$4
            where project_id=$1 and id=$2 and (definition->>'Revision')::bigint=$5
            """, proposal.Candidate.ProjectId.Value, proposal.Id.Value, JsonSerializer.Serialize(proposal),
            proposal.Summarize().Dashboard?.Value, proposal.Revision - 1) != 1)
            throw new Rejection("stale_revision");
    }

    private readonly ISql _db;
}

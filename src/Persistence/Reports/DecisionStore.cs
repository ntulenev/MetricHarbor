using System.Collections.Immutable;
using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Keeps private revision history separate from report data and rechecks the published source per query.
/// </summary>
public sealed class DecisionStore : IDecisionStore
{
    /// <summary>
    /// Uses the report transaction for revision writes and reads.
    /// </summary>
    /// <param name="db">
    /// Current SQL session.
    /// </param>
    public DecisionStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public async Task AppendAsync(ReportDecision decision)
    {
        await _db.ExecuteAsync("""
            insert into report_decisions(project_id,id,revision,edition_id,owner_id,due,closed,
                updated_at,definition)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
            """, decision.Project.Value, decision.Id.Value, decision.Revision, decision.Source.Edition.Value,
            decision.Owner?.Value, decision.Due, decision.Closed, decision.Updated,
            JsonSerializer.Serialize(decision));
    }

    /// <inheritdoc/>
    public async Task<DecisionPage> ListAsync(ProjectId project, DateTime now, DecisionSearch search,
        DecisionId? history, (int Cursor, int Limit) window)
    {
        var result = (await _db.QueryAsync("""
            with visible as materialized (
              select e.id from report_editions e
              join dashboards b on b.project_id=e.project_id and b.id=e.dashboard_id
              join dashboard_revisions r on r.project_id=b.project_id and r.dashboard_id=b.id
                and r.revision=b.published
              where e.project_id=$1 and e.status='published' and e.expires_at>$2
                and ($3::uuid is null or e.id=$3)
                and exists(select from jsonb_array_elements(r.definition#>'{Design,Pages}') p
                  where p#>>'{Id,Value}'=e.page_id::text)
            ), matches as materialized (
              select d.id,d.revision,d.updated_at,d.due from report_decisions d
              join visible v on v.id=d.edition_id
              where d.project_id=$1 and ($4::uuid is null or d.owner_id=$4)
                and ($5::date is null or d.due<=$5) and ($6::boolean is null or d.closed=$6)
                and ($7::uuid is null and not exists(
                  select from report_decisions n where n.project_id=d.project_id and n.id=d.id
                    and n.revision>d.revision) or d.id=$7)
            ), windowed as (
              select *,row_number() over (order by case when $7 is not null then revision end desc,
                due nulls last,updated_at desc,id) as pos from matches order by pos limit $8 offset $9
            )
            select (select count(*)::int from matches),
              coalesce(jsonb_agg(d.definition order by w.pos),'[]')::text
            from windowed w join report_decisions d on d.project_id=$1 and d.id=w.id and d.revision=w.revision
            """, r => (Count: r.GetInt32(0),
            Items: JsonSerializer.Deserialize<ImmutableArray<ReportDecision>>(r.GetString(1))),
            project.Value, now, search.Edition?.Value, search.Owner?.Value,
            search.Through, search.Closed, history?.Value, window.Limit, window.Cursor)).Single();
        var next = window.Cursor + result.Items.Length;
        return new(result.Items, result.Count, next < result.Count ? next : null);
    }

    private readonly ISql _db;
}

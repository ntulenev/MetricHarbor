using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Projects active incidents and recent changes onto the current publication.
/// </summary>
public sealed class MarkerStore : IMarkerStore
{
    /// <summary>
    /// Uses the dashboard read scope.
    /// </summary>
    /// <param name="db">
    /// Current database session.
    /// </param>
    public MarkerStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<AlertMarker[]> MarkersAsync(ProjectId project, DashboardId board) =>
        _db.QueryAsync("""
            with visible as (
                select distinct w.project_id,w.metric_id,w.version
                from widget_metrics w join dashboards d on d.project_id=w.project_id
                    and d.id=w.dashboard_id and d.published=w.revision
                where w.project_id=$1 and w.dashboard_id=$2
            )
            select metric_id,version,definition#>>'{Rule,Severity}','active',
                (definition->>'Since')::date, (definition#>>'{Reading,Day}')::date
            from visible join alert_watches using(project_id,metric_id,version)
            where definition->>'Since' is not null
            union all
            select v.metric_id,v.version,h.definition#>>'{Watch,Rule,Severity}',h.kind,
                (h.definition#>>'{Watch,Reading,Day}')::date,
                (h.definition#>>'{Watch,Reading,Day}')::date
            from visible v join lateral (
                select e.definition,e.kind from alert_events e where e.project_id=v.project_id
                    and e.metric_id=v.metric_id and e.version=v.version
                    and e.kind in ('raised','recovered','resolve','retired')
                order by e.id desc limit $3
            ) h on true
            """, r => new AlertMarker(new(r.GetGuid(0)), r.GetInt32(1), r.GetString(2),
            r.GetString(3), r.GetFieldValue<DateOnly>(4), r.GetFieldValue<DateOnly>(5)),
            project.Value, board.Value, MAX_CHANGES);

    private const int MAX_CHANGES = 25;
    private readonly ISql _db;
}

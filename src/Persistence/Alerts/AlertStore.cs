using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Stores immutable monitor snapshots within the caller transaction.
/// </summary>
public sealed class AlertStore : IAlertStore
{
    /// <summary>
    /// Uses the current database session.
    /// </summary>
    /// <param name="db">
    /// Transaction bound SQL executor.
    /// </param>
    public AlertStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<AlertWatch[]> ListAsync(ProjectId project) => _db.QueryAsync("""
        select definition from alert_watches where project_id=$1 order by metric_id,version
        """, r => JsonSerializer.Deserialize<AlertWatch>(r.GetString(0))!, project.Value);

    /// <inheritdoc/>
    public Task<(ProjectId Project, DateTime DueAt)[]> DueAsync() => _db.QueryAsync("""
        select project_id,min(next_due) from alert_watches join projects using(project_id)
        where not archived and next_due<=now() group by project_id
        """, r => (new ProjectId(r.GetGuid(0)), r.GetDateTime(1)));

    /// <inheritdoc/>
    public async Task SaveAsync(ProjectId project, AlertWatch watch, AlertEvent? entry, DateTime? next)
    {
        await _db.ExecuteAsync("""
            insert into alert_watches(project_id,metric_id,version,definition,next_due)
            values ($1,$2,$3,$4::jsonb,$5)
            on conflict(project_id,metric_id,version) do update set
                definition=excluded.definition,next_due=excluded.next_due
            """, project.Value, watch.Metric.Value, watch.Version, JsonSerializer.Serialize(watch), next);
        if (entry != null)
            await _db.ExecuteAsync("""
                insert into alert_events(project_id,metric_id,version,kind,recorded_at,definition)
                values ($1,$2,$3,$4,$5,$6::jsonb)
                """, project.Value, watch.Metric.Value, watch.Version, entry.Kind, entry.At,
                JsonSerializer.Serialize(entry));
    }

    /// <inheritdoc/>
    public Task<AlertEvent[]> HistoryAsync(ProjectId project, AlertWatch watch, int offset, int limit) =>
        _db.QueryAsync("""
            select definition from alert_events where project_id=$1 and metric_id=$2 and version=$3
            order by id desc offset $4 limit $5
            """, r => JsonSerializer.Deserialize<AlertEvent>(r.GetString(0))!, project.Value,
            watch.Metric.Value, watch.Version, offset, limit);

    private readonly ISql _db;
}

using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Reads period evidence and persists versioned schedules within the project transaction.
/// </summary>
public sealed class QualityStore : IQualityStore
{
    /// <summary>
    /// Uses the current database session.
    /// </summary>
    /// <param name="db">
    /// Project transaction.
    /// </param>
    public QualityStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<DeliverySchedule[]> RulesAsync(ProjectId project) =>
        _db.QueryAsync("select definition from quality_rules where project_id=$1 order by dataset_id",
            r => JsonSerializer.Deserialize<DeliverySchedule>(r.GetString(0))!, project.Value);

    /// <inheritdoc/>
    public async Task SaveAsync(ProjectId project, DeliverySchedule schedule)
    {
        await _db.ExecuteAsync("""
            insert into quality_rules(project_id,dataset_id,definition,checked_at)
            values ($1,$2,$3::jsonb,clock_timestamp())
            on conflict(project_id,dataset_id) do update set
                definition=excluded.definition,checked_at=excluded.checked_at
            """, project.Value, schedule.Dataset.Value, JsonSerializer.Serialize(schedule));
    }

    /// <inheritdoc/>
    public async Task<WindowCoverage> CoverageAsync(ProjectId project, DatasetId dataset, DeliveryRule rule,
        ReportingWindow window)
    {
        var result = await _db.QueryAsync("""
            with totals as (
                select count(*) as rows,coalesce(array_agg(distinct payload->$5::text->>'Text')
                    filter(where $5::text is not null and payload->$5::text->>'Text'=any($6::text[])),
                    '{}'::text[]) as groups
                from observations where project_id=$1 and dataset_id=$2 and observed_at >= $3
                    and observed_at < $4
            )
            select rows,groups,b.batch_id,b.at,(b.receipt->>'End')::timestamptz
            from totals left join lateral (
                select batch_id,at,receipt from import_batches where project_id=$1 and dataset_id=$2
                    and receipt->>'Status'='accepted'
                order by at desc,batch_id limit 1
            ) b on true
            """, r => new WindowCoverage(r.GetInt64(0), [.. r.GetFieldValue<string[]>(1)],
                r.IsDBNull(2) ? null : new(r.GetGuid(2)), r.IsDBNull(3) ? null : r.GetDateTime(3),
                r.IsDBNull(4) ? null : r.GetDateTime(4)), project.Value, dataset.Value, window.From,
                window.Until, rule.GroupField?.Value, rule.Groups.ToArray());
        return result.Single();
    }

    private readonly ISql _db;
}

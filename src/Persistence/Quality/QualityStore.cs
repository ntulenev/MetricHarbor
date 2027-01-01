using System.Collections.Immutable;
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
    public async Task<DeliveryEvidence?> EvidenceAsync(Dataset schema, DateOnly from, DateOnly to)
    {
        // Include the start of any weekly or monthly period crossing the left boundary.
        const int LONGEST_PERIOD_DAYS = 31;
        var lower = DateOnly.FromDayNumber(Math.Max(0, from.DayNumber - LONGEST_PERIOD_DAYS));
        var result = await _db.QueryAsync("""
            select definition, array(
                select period from quality_issues where project_id=$1 and dataset_id=$2
                  and period >= $3 and period < $4 and state in ('open','acknowledged')
                  and rule_revision=(r.definition->>'Revision')::bigint
            ), first_period, array(
                select period from quality_pending where project_id=$1 and dataset_id=$2
                  and period >= $3 and period < $4
            ) from quality_rules r where project_id=$1 and dataset_id=$2
            """, r => new DeliveryEvidence(JsonSerializer.Deserialize<DeliverySchedule>(r.GetString(0))!,
                r.IsDBNull(2) ? null : r.GetFieldValue<DateOnly>(2), [.. r.GetFieldValue<DateOnly[]>(1)])
            {
                Pending = [.. r.GetFieldValue<DateOnly[]>(3)]
            },
            schema.ProjectId.Value, schema.Id.Value, lower, to);
        return result.Length == 0 ? null : result.Single();
    }

    /// <inheritdoc/>
    public async Task ExtendAsync(Dataset schema, ImmutableArray<DateOnly> periods)
    {
        if (periods.IsDefaultOrEmpty)
            return;
        await _db.ExecuteAsync("""
            with extended as (
                update quality_rules set first_period=$3 where project_id=$1 and dataset_id=$2
                returning project_id,dataset_id
            )
            insert into quality_pending(project_id,dataset_id,period)
            select project_id,dataset_id,unnest($4::date[]) from extended on conflict do nothing
            """, schema.ProjectId.Value, schema.Id.Value, periods[^1], periods.ToArray());
    }

    /// <inheritdoc/>
    public Task<DeliveryProgress[]> ProgressAsync(ProjectId project) =>
        _db.QueryAsync("""
            select definition, first_period, (
                select count(*)::int from quality_pending p
                where p.project_id=r.project_id and p.dataset_id=r.dataset_id
            ) from quality_rules r where project_id=$1 order by dataset_id
            """, r =>
        {
            var schedule = JsonSerializer.Deserialize<DeliverySchedule>(r.GetString(0))!;
            return new DeliveryProgress(schedule.Dataset, schedule.Revision, schedule.Rule, schedule.Latest,
                r.IsDBNull(1) ? null : r.GetFieldValue<DateOnly>(1), r.GetInt32(2));
        }, project.Value);

    /// <inheritdoc/>
    public Task<DeliverySchedule[]> RulesAsync(ProjectId project) =>
        _db.QueryAsync("select definition from quality_rules where project_id=$1 order by dataset_id",
            r => JsonSerializer.Deserialize<DeliverySchedule>(r.GetString(0))!, project.Value);

    /// <inheritdoc/>
    public async Task SaveAsync(ProjectId project, DeliverySchedule schedule, DateTime? next)
    {
        await _db.ExecuteAsync("""
            insert into quality_rules(project_id,dataset_id,definition,checked_at,next_due,first_period)
            values ($1,$2,$3::jsonb,clock_timestamp(),$4,$5)
            on conflict(project_id,dataset_id) do update set
                definition=excluded.definition,checked_at=excluded.checked_at,next_due=excluded.next_due,
                first_period=case when quality_rules.definition->'Revision'=excluded.definition->'Revision'
                    then quality_rules.first_period else excluded.first_period end
            """, project.Value, schedule.Dataset.Value, JsonSerializer.Serialize(schedule), next,
            schedule.Latest?.Window.Start);
    }

    /// <inheritdoc/>
    public async Task<WindowCoverage> CoverageAsync(ProjectId project, DatasetId dataset, DeliveryRule rule,
        ReportingWindow window)
    {
        var result = await _db.QueryAsync("""
            with totals as (
                select count(*) as rows,coalesce(array_agg(distinct payload->$5::text->>'Text')
                    filter(where $5::text is not null and payload->$5::text->>'Text'=any($6::text[])),
                    '{}'::text[]) as groups,
                    array_agg(distinct batch_id) filter(where batch_id is not null) as batches
                from observations where project_id=$1 and dataset_id=$2 and observed_at >= $3
                    and observed_at < $4
            )
            select rows,groups,b.batch_id,b.at,(b.receipt->>'End')::timestamptz
            from totals left join lateral (
                select batch_id,at,receipt from import_batches where project_id=$1 and dataset_id=$2
                    and receipt->>'Status'='accepted'
                    and case when totals.rows>0 then batch_id=any(totals.batches) else at >= $3 end
                order by at desc,batch_id limit 1
            ) b on true
            """, r => new WindowCoverage(r.GetInt64(0), [.. r.GetFieldValue<string[]>(1)],
                r.IsDBNull(2) ? null : new(r.GetGuid(2)), r.IsDBNull(3) ? null : r.GetDateTime(3),
                r.IsDBNull(4) ? null : r.GetDateTime(4)), project.Value, dataset.Value, window.From,
                window.Until, rule.GroupField?.Value, rule.Groups.ToArray());
        return result.Single();
    }

    /// <inheritdoc/>
    public Task<QualityEvent[]> EventsAsync(ReportScope scope, long cursor, int limit) =>
        _db.QueryAsync("""
            select e.sequence::text,e.issue_id,e.dataset_id,e.period,e.at,e.kind,e.finding
            from quality_events e
            where e.project_id=$1 and e.sequence>$2 and ($3::uuid[] is null or e.dataset_id=any($3))
                and e.kind in ('opened','updated','resolved','reopened','retired')
            order by e.sequence limit $4
            """, r => new QualityEvent(r.GetString(0), new(r.GetGuid(1)), new(r.GetGuid(2)),
                r.GetFieldValue<DateOnly>(3), r.GetDateTime(4), r.GetString(5), r.GetString(6)),
            scope.ProjectId.Value, cursor, scope.Allowed?.Select(id => id.Value).ToArray(), limit);

    /// <inheritdoc/>
    public Task<ProjectId[]> DueAsync() => _db.QueryAsync("""
        select distinct r.project_id from quality_rules r join projects p using(project_id)
        join datasets d on d.project_id=r.project_id and d.id=r.dataset_id
        where not p.archived and not (d.definition->>'Archived')::boolean and r.next_due is not null
            and (r.next_due<=now() or d.last_imported_at>r.checked_at or exists(
                select from quality_pending w where w.project_id=r.project_id and w.dataset_id=r.dataset_id))
        order by r.project_id
        """, r => new ProjectId(r.GetGuid(0)));

    /// <inheritdoc/>
    public async Task<DateOnly[]> ChangedAsync(ProjectId project, DatasetId dataset, bool discard)
    {
        if (discard)
        {
            await _db.ExecuteAsync("delete from quality_pending where project_id=$1 and dataset_id=$2",
                project.Value, dataset.Value);
            return [];
        }
        return await _db.QueryAsync("""
            delete from quality_pending where project_id=$1 and dataset_id=$2 and period in (
                select period from quality_pending where project_id=$1 and dataset_id=$2
                order by period limit $3)
            returning period
            """, r => r.GetFieldValue<DateOnly>(0), project.Value, dataset.Value, CHANGE_BATCH);
    }

    /// <inheritdoc/>
    public async Task<QualityIssue?> CurrentAsync(ProjectId project, DatasetId dataset, long revision,
        DateOnly start) => (await _db.QueryAsync("""
        select definition from quality_issues where project_id=$1 and dataset_id=$2
            and rule_revision=$3 and period=$4
        """, Read, project.Value, dataset.Value, revision, start)).SingleOrDefault();

    /// <inheritdoc/>
    public async Task<QualityIssue> FindAsync(ProjectId project, QualityIssueId id) =>
        (await _db.QueryAsync("select definition from quality_issues where project_id=$1 and id=$2",
            Read, project.Value, id.Value)).SingleOrDefault() ?? throw new Rejection("not_found");

    /// <inheritdoc/>
    public Task<QualityIssue[]> OutstandingAsync(ProjectId project, DatasetId dataset) =>
        _db.QueryAsync("""
            select definition from quality_issues where project_id=$1 and dataset_id=$2
                and state in ('open','acknowledged') order by period
            """, Read, project.Value, dataset.Value);

    /// <inheritdoc/>
    public Task<QualityIssue[]> IssuesAsync(ProjectId project, bool closed, int offset, int limit) =>
        _db.QueryAsync("""
            select definition from quality_issues where project_id=$1 and
                (state in ('resolved','retired'))=$2 order by updated_at desc,id offset $3 limit $4
            """, Read, project.Value, closed, offset, limit);

    /// <inheritdoc/>
    public Task<QualityHistory[]> HistoryAsync(ProjectId project, QualityIssueId id, int offset, int limit) =>
        _db.QueryAsync("""
            select revision,at,kind,actor,assignee,note,finding from quality_events
            where project_id=$1 and issue_id=$2 order by revision desc offset $3 limit $4
            """, r => new QualityHistory(r.GetInt64(0), r.GetDateTime(1), r.GetString(2),
                r.IsDBNull(3) ? null : new(r.GetGuid(3)), r.IsDBNull(4) ? null : new(r.GetGuid(4)),
                r.IsDBNull(5) ? null : r.GetString(5), r.GetString(6)), project.Value, id.Value,
            offset, limit);

    /// <inheritdoc/>
    public async Task RecordAsync(ProjectId project, QualityIssue issue, string kind, UserId? user,
        string? note)
    {
        await _db.ExecuteAsync("""
            insert into quality_issues(project_id,dataset_id,id,rule_revision,period,state,updated_at,
                definition)
            values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
            on conflict(project_id,id) do update set state=excluded.state,updated_at=excluded.updated_at,
                definition=excluded.definition
            """, project.Value, issue.Dataset.Value, issue.Id.Value, issue.RuleRevision,
            issue.Evidence.Window.Start, issue.State, issue.Updated, JsonSerializer.Serialize(issue));
        await _db.ExecuteAsync("""
            insert into quality_events(project_id,dataset_id,issue_id,revision,period,kind,at,finding,
                actor,assignee,note)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
            """, project.Value, issue.Dataset.Value, issue.Id.Value, issue.Revision,
            issue.Evidence.Window.Start, kind, issue.Updated, issue.Evidence.Status, user?.Value,
            issue.Assignee?.Value, note);
    }

    /// <inheritdoc/>
    public async Task<bool> EligibleAsync(ProjectId project, UserId user) => (await _db.QueryAsync("""
        select exists(select from memberships m join users u on u.id=m.user_id
            where m.project_id=$1 and m.user_id=$2 and m.role in ('admin','editor') and not u.blocked)
        """, r => r.GetBoolean(0), project.Value, user.Value)).Single();

    private static QualityIssue Read(Npgsql.NpgsqlDataReader reader) =>
        JsonSerializer.Deserialize<QualityIssue>(reader.GetString(0))!;

    private const int CHANGE_BATCH = 32;
    private readonly ISql _db;
}

using System.Collections.Immutable;
using System.Text.Json;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Persists schedules and their idempotent period history.
/// </summary>
public sealed class ReviewStore : IReviewStore
{
    /// <summary>
    /// Connects the review workflow to its dependencies.
    /// </summary>
    /// <param name="db">
    /// Current transaction.
    /// </param>
    public ReviewStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<ReportSlot[]> SlotsAsync(ProjectId project, DateTime now) =>
        _db.QueryAsync("""
            select expires_at,status,previous_id is not null from report_editions
            where project_id=$1 and expires_at>$2
            """, r => new ReportSlot(r.GetDateTime(0), r.GetString(1), r.GetBoolean(2)),
            project.Value, now);

    /// <inheritdoc/>
    public async Task SuspendAsync(ProjectId project, ReviewSchedule state)
    {
        if (state.Cadence.Enabled)
            throw new Rejection("invalid_request");
        if (await _db.ExecuteAsync("""
            update review_schedules set revision=$3,definition=$4::jsonb - 'DispatchAt',due_at=null
            where project_id=$1 and view_id=$2 and revision=$3-1
            """, project.Value, state.View.Value, state.Revision, JsonSerializer.Serialize(state)) != 1)
            throw new Rejection("stale_revision");
    }

    /// <inheritdoc/>
    public async Task<ReviewSchedule?> FindAsync(ProjectId project, ViewId view, long? revision = null)
        => (await _db.QueryAsync("""
            select definition from review_schedules
            where project_id=$1 and view_id=$2 and ($3::bigint is null or revision=$3)
            """, r => JsonSerializer.Deserialize<ReviewSchedule>(r.GetString(0))!,
            project.Value, view.Value, revision)).SingleOrDefault();

    /// <inheritdoc/>
    public Task<(ReviewSchedule Schedule, bool Eligible)[]> EnabledAsync(ProjectId project) =>
        _db.QueryAsync("""
            select s.definition,s.due_at,exists(
                select from live_views v
                join dashboards d on d.project_id=v.project_id and d.id=v.dashboard_id
                    and d.published=v.publication
                join projects p on p.project_id=v.project_id and not p.archived
                join memberships m on m.project_id=v.project_id and m.user_id=s.owner_id and m.role='admin'
                join users u on u.id=m.user_id and not u.blocked
                where v.project_id=s.project_id and v.id=s.view_id and v.team
                    and v.revision=(s.definition->>'ViewRevision')::bigint
                    and coalesce(p.preferences->>'zone','UTC')=s.definition->>'Zone')
            from review_schedules s where s.project_id=$1 and s.due_at is not null order by s.view_id
            """, r => (JsonSerializer.Deserialize<ReviewSchedule>(r.GetString(0))! with
        {
            DispatchAt = r.GetDateTime(1)
        }, r.GetBoolean(2)),
            project.Value);

    /// <inheritdoc/>
    public Task<ReviewSchedule[]> PausedAsync(ProjectId project) =>
        _db.QueryAsync("""
            (select definition from review_schedules where project_id=$1 and due_at is null
                and definition->>'Status'<>'view deleted' order by view_id)
            union all
            (select definition from review_schedules where project_id=$1
                and definition->>'Status'='view deleted'
                order by (definition->>'RetiredAt')::timestamptz desc nulls last,view_id limit $2)
            """, r => JsonSerializer.Deserialize<ReviewSchedule>(r.GetString(0))!, project.Value,
            RETIRED_LIMIT);

    /// <inheritdoc/>
    public Task<ReviewDue[]> DueAsync(DateTime now) =>
        _db.QueryAsync("""
            select project_id,view_id,owner_id,revision,due_at from review_schedules
            where due_at <= $1 order by due_at,project_id,view_id limit $2
            """, r => new ReviewDue(new(r.GetGuid(0)), new(r.GetGuid(1)), new(r.GetGuid(2)),
            r.GetInt64(3), r.GetDateTime(4)), now, BATCH);

    /// <inheritdoc/>
    public async Task<bool> ActiveAsync(ProjectId project, UserId owner) =>
        (await _db.QueryAsync("""
            select exists(select from memberships m join users u on u.id=m.user_id
            where m.project_id=$1 and m.user_id=$2 and m.role='admin' and not u.blocked)
            """, r => r.GetBoolean(0), project.Value, owner.Value)).Single();

    /// <inheritdoc/>
    public async Task SaveAsync(ProjectId project, UserId owner, ReviewSchedule state, DateTime? dueAt)
    {
        await _db.ExecuteAsync("""
            insert into review_schedules(project_id,view_id,owner_id,revision,definition,due_at)
            values ($1,$2,$3,$4,$5::jsonb - 'DispatchAt',$6::timestamptz)
            on conflict(project_id,view_id) do update set owner_id=excluded.owner_id,
              revision=excluded.revision,definition=excluded.definition,due_at=excluded.due_at
            """, project.Value, state.View.Value, owner.Value, state.Revision,
            JsonSerializer.Serialize(state), dueAt);
    }

    /// <inheritdoc/>
    public async Task<EditionId?> PriorAsync(ProjectId project, ReviewSchedule state, DateOnly end) =>
        (await _db.QueryAsync("""
            select edition_id from review_runs where project_id=$1 and view_id=$2
                and frequency=$3 and cutoff=$4
            """, r => new EditionId(r.GetGuid(0)), project.Value, state.View.Value,
            state.Cadence.Frequency, end)).SingleOrDefault();

    /// <inheritdoc/>
    public async Task RecordAsync(ProjectId project, ReviewSchedule completed)
    {
        await _db.ExecuteAsync("""
            insert into review_runs(project_id,view_id,frequency,cutoff,edition_id)
            values($1,$2,$3,$4,$5)
            """, project.Value, completed.View.Value, completed.Cadence.Frequency,
            completed.LastPeriod, completed.Draft!.Value);
    }

    /// <inheritdoc/>
    public async Task<ReviewFeed> FeedAsync(ProjectId project, UserId user, bool drafts, DateTime now,
        (int Cursor, int Limit) window)
    {
        var enrolled = (await _db.QueryAsync("""
            select exists(select from review_preferences where project_id=$1 and user_id=$2)
            """, r => r.GetBoolean(0), project.Value, user.Value)).Single();
        if (!drafts && !enrolled)
            return new(false, [], 0, window.Cursor, null);
        // Only identifiers are materialized for the count, capped by the project's retention limit.
        var ids = await _db.QueryAsync("""
                select e.id
                from report_editions e join dashboards d on d.project_id=e.project_id
                    and d.id=e.dashboard_id and d.published=e.publication
                where e.project_id=$1 and e.expires_at>$2 and
                  (($3 and e.status='draft') or (not $3 and e.status='published' and
                    e.published_at >= (select since_at from review_preferences
                      where project_id=$1 and user_id=$4)))
                order by coalesce(e.published_at,e.captured_at) desc,e.id
            """, r => r.GetGuid(0), project.Value, now, drafts, user.Value);
        var page = ids.Skip(window.Cursor).Take(window.Limit).ToArray();
        if (page.Length == 0)
            return new(enrolled, [], ids.Length, window.Cursor, null);
        var rows = await _db.QueryAsync("""
            with visible as (
                select e.*,coalesce(e.published_at,e.captured_at) as stamp
                from report_editions e where e.project_id=$1 and e.id=any($2)
            )
            select v.id,v.dashboard_id,v.page_id,v.title,v.stamp,v.incomplete,
              v.definition->>'DashboardName', v.definition->>'ViewName',
              (v.definition#>>'{Selection,From}')::date, (v.definition#>>'{Selection,To}')::date,
              v.previous_id, v.publication, v.status,
              case when $3 then (
                select jsonb_agg(jsonb_build_object(
                    'Title',w->>'Title','Metric',data->'MetricKey','Version',m.version,
                    'From',data->>'From','To',data->>'To','AlertSince',a.definition->>'Since',
                    'Issue',case when q.id is not null then jsonb_build_object('Value',q.id) end))
                from jsonb_array_elements(v.definition->'Readings') w
                cross join lateral (select w->'Data' as data) reading
                join metric_versions m on m.project_id=v.project_id
                    and m.metric_id=(w#>>'{Metric,Value}')::uuid and m.version=(data->>'Version')::int
                left join alert_watches a on a.project_id=m.project_id and a.metric_id=m.metric_id
                    and a.version=m.version and (a.definition->>'Since')::date < (data->>'To')::date
                    and (a.definition#>>'{Reading,Day}')::date >= (data->>'From')::date
                left join lateral (
                    select i.id from quality_issues i
                    cross join lateral (select i.definition#>>'{Rule,GroupField,Value}' as field) group_key
                    where i.project_id=m.project_id and i.dataset_id=m.dataset_id
                      and i.state in ('open','acknowledged')
                      and i.period < (data->>'To')::date
                      and i.period + case when i.definition#>>'{Rule,Period}'='weekly' then 7 else 1 end
                        > (data->>'From')::date
                      and (i.definition#>>'{Evidence,Status}' <> 'missing_groups' or
                        case
                          when data->'Filters' ? field then
                            i.definition#>'{Evidence,Missing}' ? (data->'Filters'->>field)
                          when data->'AnyOf' ? field then
                            i.definition#>'{Evidence,Missing}' ?| array(
                              select jsonb_array_elements_text(data->'AnyOf'->field))
                          else true
                        end)
                    order by i.period desc,i.id limit 1
                ) q on true
                where not (data->>'EmptyIntersection')::boolean and
                    (q.id is not null or a.definition->>'Since' is not null)
              ) end,v.definition->'Selection',v.definition->>'SelectionLabels'
            from visible v order by v.stamp desc,v.id
            """, r => new ReviewNotice(new(r.GetGuid(0)), new(r.GetGuid(1)), new(r.GetGuid(2)),
            r.GetString(3), r.GetDateTime(4), r.GetBoolean(5), r.IsDBNull(6) ? null : r.GetString(6),
            r.IsDBNull(7) ? null : r.GetString(7), r.GetFieldValue<DateOnly>(8),
            r.GetFieldValue<DateOnly>(9), r.IsDBNull(10) ? null : new(r.GetGuid(10)), r.GetInt64(11),
            r.GetString(12), r.IsDBNull(13) ? [] :
                JsonSerializer.Deserialize<ImmutableArray<ReviewSignal>>(r.GetString(13)),
            JsonSerializer.Deserialize<MetricQuery>(r.GetString(14))!,
            r.IsDBNull(15) ? null : JsonSerializer.Deserialize<ImmutableDictionary<string, string>>(
                r.GetString(15))),
            project.Value, page, drafts);
        var next = window.Cursor + rows.Length;
        return new(enrolled, [.. rows], ids.Length, window.Cursor, next < ids.Length ? next : null);
    }

    /// <inheritdoc/>
    public async Task SubscribeAsync(ProjectId project, UserId user, bool enabled)
    {
        await _db.ExecuteAsync(enabled
            ? "insert into review_preferences values ($1,$2,now()) on conflict do nothing"
            : "delete from review_preferences where project_id=$1 and user_id=$2",
            project.Value, user.Value);
    }

    private const int RETIRED_LIMIT = 25;
    private const int BATCH = 25;

    private readonly ISql _db;
}

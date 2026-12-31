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
    public Task<ReviewSchedule[]> ListAsync(ProjectId project) =>
        _db.QueryAsync("""
            select definition from review_schedules where project_id=$1 order by view_id
            """, r => JsonSerializer.Deserialize<ReviewSchedule>(r.GetString(0))!, project.Value);

    /// <inheritdoc/>
    public Task<ReviewDue[]> DueAsync(DateTime now) =>
        _db.QueryAsync("""
            select project_id,view_id,owner_id,revision from review_schedules
            where due_at <= $1 order by due_at,project_id,view_id limit $2
            """, r => new ReviewDue(new(r.GetGuid(0)), new(r.GetGuid(1)), new(r.GetGuid(2)),
            r.GetInt64(3)), now, BATCH);

    /// <inheritdoc/>
    public async Task<bool> ActiveAsync(ProjectId project, UserId owner) =>
        (await _db.QueryAsync("""
            select exists(select from memberships m join users u on u.id=m.user_id
            where m.project_id=$1 and m.user_id=$2 and m.role='admin' and not u.blocked)
            """, r => r.GetBoolean(0), project.Value, owner.Value)).Single();

    /// <inheritdoc/>
    public async Task SaveAsync(ProjectId project, UserId owner, ReviewSchedule state, DateTime? retry)
    {
        await _db.ExecuteAsync("""
            insert into review_schedules(project_id,view_id,owner_id,revision,definition,due_at)
            values ($1,$2,$3,$4,$5::jsonb,case when $6 then
                coalesce($7::timestamptz, $8::date::timestamp at time zone $9) end)
            on conflict(project_id,view_id) do update set owner_id=excluded.owner_id,
              revision=excluded.revision,definition=excluded.definition,due_at=excluded.due_at
            """, project.Value, state.View.Value, owner.Value, state.Revision,
            JsonSerializer.Serialize(state), state.Cadence.Enabled, retry, state.Next, state.Zone);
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

    private const int BATCH = 25;

    private readonly ISql _db;
}

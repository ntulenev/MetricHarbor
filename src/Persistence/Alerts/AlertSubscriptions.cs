using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Uses the incident event log as a transactional delivery queue.
/// </summary>
public sealed class AlertSubscriptions : IAlertSubscriptions
{
    /// <summary>
    /// Uses the database transaction for cursor updates.
    /// </summary>
    /// <param name="db">
    /// Current database session.
    /// </param>
    public AlertSubscriptions(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public async Task<AlertChannel> ReadAsync(ProjectId project, string alias, string kind) =>
        (await _db.QueryAsync("""
            select preference,revision,last_sent,leased_until is not null from alert_subscriptions
            where project_id=$1 and alias=$2
            """, r => new AlertChannel(alias, kind,
            JsonSerializer.Deserialize<AlertSubscription>(r.GetString(0))!, r.GetInt64(1),
            r.IsDBNull(2) ? null : r.GetDateTime(2), r.GetBoolean(3)), project.Value, alias))
            .SingleOrDefault() ?? new(alias, kind, new(false, false, 0, 0), 1);

    /// <inheritdoc/>
    public async Task SaveAsync(ProjectId project, AlertChannel channel)
    {
        await _db.ExecuteAsync("""
            insert into alert_subscriptions(project_id,alias,preference,revision,position)
            values($1,$2,$3::jsonb,$4,(select coalesce(max(id),0) from alert_events where project_id=$1))
            on conflict(project_id,alias) do update set preference=excluded.preference,
                revision=excluded.revision,leased_until=null,position=case
                when (alert_subscriptions.preference->>'Enabled')::boolean
                and (excluded.preference->>'Enabled')::boolean then alert_subscriptions.position
                else excluded.position end
            """, project.Value, channel.Alias, JsonSerializer.Serialize(channel.Subscription),
            channel.Revision);
    }

    /// <inheritdoc/>
    public async Task<AlertBatch?> LeaseAsync(ProjectId project, AlertChannel channel, DateTime now)
    {
        if (!channel.Subscription.CanSend(now))
            return null;
        var items = await _db.QueryAsync("""
            select e.id,e.definition from alert_events e join alert_subscriptions s using(project_id)
            join projects p using(project_id)
            where project_id=$1 and s.alias=$2 and s.revision=$3 and not p.archived
                and (s.leased_until is null or s.leased_until<=$4)
                and e.id>s.position and e.kind in ('raised','recovered','resolve','retired')
                and (not $5 or e.definition#>>'{Watch,Rule,Severity}'='critical')
            order by e.id limit $6
            """, r =>
        {
            var entry = JsonSerializer.Deserialize<AlertEvent>(r.GetString(1))!;
            var watch = entry.Watch;
            return new AlertNotice(r.GetInt64(0), watch.Key, watch.Version, watch.Rule.Severity,
                entry.Kind, watch.Reading!.Day);
        }, project.Value, channel.Alias, channel.Revision, now, channel.Subscription.CriticalOnly, MAX_BATCH);
        if (items.Length == 0)
            return null;
        var until = now.AddMinutes(RETRY_MINUTES);
        await _db.ExecuteAsync("""
            update alert_subscriptions set leased_until=$3 where project_id=$1 and alias=$2
            """, project.Value, channel.Alias, until);
        return new(project, channel.Alias, channel.Revision, until, [.. items]);
    }

    /// <inheritdoc/>
    public async Task CompleteAsync(AlertBatch batch, DateTime now)
    {
        await _db.ExecuteAsync("""
            update alert_subscriptions set position=$3,last_sent=$4,leased_until=null
            where project_id=$1 and alias=$2 and revision=$5 and leased_until=$6
            """, batch.Project.Value, batch.Alias, batch.Notices[^1].Sequence, now,
            batch.Revision, batch.Until);
    }

    private const int MAX_BATCH = 50;
    private const int RETRY_MINUTES = 5;
    private readonly ISql _db;
}

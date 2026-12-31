using System.Diagnostics;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Stores the portal directory, membership and append-only action log.
/// </summary>
public sealed class Registry : IRegistry
{
    /// <summary>
    /// Connects the registry dependencies.
    /// </summary>
    /// <param name="db">
    /// Executes parameterized statements on the current transaction.
    /// </param>
    public Registry(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public async Task<Account> IdentifyAsync(Actor actor, bool bootstrap)
    {
        if (actor.Service)
            throw new Rejection("forbidden");
        var existing = await _db.QueryAsync(
            "select id,name,portal,blocked,revision from users where issuer=$1 and " + "subject=$2",
            ReadAccount, actor.Issuer, actor.Subject);
        var account = existing.SingleOrDefault() ?? (await _db.QueryAsync("""
            insert into users(id,issuer,subject,name,portal) values(gen_random_uuid(),$1,$2,$3,$4 and not
            exists(select from users where portal))
            on conflict(issuer,subject) do update set name=excluded.name returning
            id,name,portal,blocked,revision
            """, ReadAccount, actor.Issuer, actor.Subject, actor.Name, bootstrap)).Single();
        if (account.Blocked)
            throw new Rejection("forbidden");
        return account;
    }

    /// <inheritdoc/>
    public async Task<(UserId User, bool Blocked, bool Archived, string? Role)?> MembershipAsync(Actor actor,
        ProjectId project)
    {
        if (!_db.Snapshot || actor.Service || actor == Actor.Visitor)
            return null;

        // A missing administrator requires the full aggregate's integrity check.
        var result = await _db.QueryAsync("""
            select u.id,u.blocked,p.archived,m.role
            from users u join projects p on p.project_id=$3
            left join memberships m on m.project_id=p.project_id and m.user_id=u.id
            where u.issuer=$1 and u.subject=$2 and exists(
                select from memberships a where a.project_id=p.project_id and a.role='admin')
            """, r => (new UserId(r.GetGuid(0)), r.GetBoolean(1), r.GetBoolean(2),
            r.IsDBNull(3) ? null : r.GetString(3)), actor.Issuer, actor.Subject, project.Value);
        return result.Length == 0 ? null : result.Single();
    }

    /// <inheritdoc/>
    public Task<Account[]> UsersAsync()
    => _db.QueryAsync("select id,name,portal,blocked,revision from users order by name,id", ReadAccount);

    /// <inheritdoc/>
    public async Task BlockAsync(UserId user, bool blocked, long expected, UserId administrator,
        string channel)
    {
        if (await _db.ExecuteAsync("update users set blocked=$1,revision=revision+1 where id=$2 and " +
            "revision=$3 and not portal", blocked, user.Value, expected) != 1)
            throw new Rejection("stale_revision");
        await _db.ExecuteAsync("""
            insert into installation_audit(actor, action, target, channel) values ($1,$2,$3,$4)
            """, administrator.Value, blocked ? "block" : "unblock", user.Value, channel);
    }

    /// <inheritdoc/>
    public Task<ProjectInfo[]> ListAsync(Account account,
        int offset = 0, int? limit = null, ProjectId? project = null, ProjectSlug? slug = null)
    => _db.QueryAsync("""
        select p.project_id,slug,p.name,archived,revision,m.role,
        array(select u.name from memberships a join users u on a.user_id=u.id where
        a.project_id=p.project_id and a.role='admin' order by
        u.name),last_imported_at,p.anonymous_viewer,case when m.role='admin' then p.public_address end,
              case when dest.valid then p.preferences->>'landing' else '' end,
            coalesce(p.preferences->>'zone','UTC'),
            m.role is not null and coalesce(p.preferences->>'landing','')<>'' and not dest.valid
        from projects p left join memberships m on m.project_id=p.project_id and m.user_id=$1
            cross join lateral (select exists(
                select from dashboards d join dashboard_revisions r on r.project_id=d.project_id
                and r.dashboard_id=d.id and r.revision=d.published
                where m.role is not null and d.project_id=p.project_id
                and d.id::text=split_part(p.preferences->>'landing','/',1)
                and (p.preferences->>'landing'=d.id::text or exists(
                    select from jsonb_array_elements(r.definition#>'{Design,Pages}') page
                    where p.preferences->>'landing'=d.id::text||'/'||(page#>>'{Id,Value}')))
            ) as valid) dest
        where ($2 or m.role is not null) and ($5::uuid is null or p.project_id=$5)
        and ($6::text is null or p.slug=$6)
        order by p.name,p.project_id offset $3 limit $4::int
        """, r => new ProjectInfo(new(r.GetGuid(0)), new(r.GetString(1)), r.GetString(2), r.GetBoolean(3),
            r.GetInt64(4), r.IsDBNull(5) ? null : r.GetString(5), [.. r.GetFieldValue<string[]>(6)],
            r.IsDBNull(7) ? null : r.GetDateTime(7), r.GetBoolean(8), r.IsDBNull(9) ? null :
            new ProjectId(r.GetGuid(9)), r.GetString(10), r.GetString(11), r.GetBoolean(12)),
            account.Id.Value, account.Portal, offset, limit, project?.Value, slug?.Value);

    /// <inheritdoc/>
    public async Task<Project> LoadSharedAsync(ProjectId address)
    {
        var id = (await _db.QueryAsync("""
            select p.project_id from projects p where public_address=$1 and anonymous_viewer
            and not archived and exists (
                select from public_approvals a join dashboards d on d.project_id=a.project_id
                    and d.id=a.dashboard_id and d.published=a.revision
                where a.project_id=p.project_id
            )
            """, r => new ProjectId(r.GetGuid(0)), address.Value)).SingleOrDefault() ??
                throw new Rejection("not_found");
        return await LoadAsync(id, false);
    }

    /// <inheritdoc/>
    public async Task<Project> LoadAsync(ProjectId project, bool write)
    {
        var rowLock = write ? "for update" : _db.Snapshot ? "" : "for share";
        var header = await LoadHeaderAsync(project, rowLock,
            r => new
            {
                Slug = r.GetString(0),
                Name = r.GetString(1),
                Archived = r.GetBoolean(2),
                Revision =
                r.GetInt64(3),
                AnonymousViewer = r.GetBoolean(4),
                Address = r.IsDBNull(5) ? null :
                new ProjectId(r.GetGuid(5))
            });
        var members = await _db.QueryAsync(
            "select user_id,role from memberships where project_id=$1 order by user_id", r =>
            new Member(new(r.GetGuid(0)), r.GetString(1)), project.Value);
        return new(project, new(header.Slug), header.Name, header.Archived, header.Revision, [.. members],
            header.AnonymousViewer, header.Address);
    }

    private async Task<T> LoadHeaderAsync<T>(ProjectId project, string rowLock,
        Func<Npgsql.NpgsqlDataReader, T> read) where T : class
    {
        var started = Stopwatch.GetTimestamp();
        try
        {
            var rows = await _db.QueryAsync(
                "select slug,name,archived,revision,anonymous_viewer,public_address from " +
                "projects where project_id=$1 " + rowLock, read, project.Value);
            return rows.SingleOrDefault() ?? throw new Rejection("not_found");
        }
        finally
        {
            if (rowLock.Length > 0)
                Operations.RecordWork(Operations.ProjectLock, _db.Category,
                    Stopwatch.GetElapsedTime(started));
        }
    }

    /// <inheritdoc/>
    public async Task SaveAsync(Project state)
    {
        var id = state.Id.Value;
        if (state.Revision == 1)
            await _db.ExecuteAsync("insert into projects(project_id,slug,name,archived,revision) " +
                "values($1,$2,$3,false,1)", id, state.Slug.Value, state.Name);
        else if (await _db.ExecuteAsync("update projects set name=$2,archived=$3,anonymous_viewer=$5," +
            "public_address=$6,revision=revision+1 where project_id=$1 and revision=$4", id, state.Name,
            state.Archived, state.Revision - 1, state.AnonymousViewer, state.PublicAddress?.Value) != 1)
            throw new Rejection("stale_revision");
        await _db.ExecuteAsync("delete from memberships where project_id=$1", id);
        foreach (var m in state.Members)
            await _db.ExecuteAsync("insert into memberships values($1,$2,$3)", id, m.UserId.Value, m.Role);
        await _db.ExecuteAsync("""
            delete from backup_operators b where b.project_id=$1 and not exists(
                select from memberships m where m.project_id=b.project_id and m.user_id=b.user_id
                and m.role='admin')
            """, id);
        await _db.ExecuteAsync("""
            delete from backup_schedules s where s.project_id=$1 and not exists(
                select from backup_operators b where b.project_id=s.project_id and b.user_id=s.owner_id)
            """, id);
        if (!state.AnonymousViewer && state.Revision > 1)
            await _db.ExecuteAsync("delete from public_approvals where project_id=$1", id);
        if (state.Archived)
            await _db.ExecuteAsync("update integration_grants set revoked=true,revision=revision+1 where " +
                "project_id=$1 and not revoked", id);
    }

    /// <inheritdoc/>
    public Task AuditAsync(ProjectId project, string actor, string action, string resource, string result,
        string channel)
    => _db.ExecuteAsync("insert into audit_entries(project_id,actor,action,resource,result," +
        "channel) values($1,$2,$3,$4,$5,$6)", project.Value, actor, action, resource, result, channel);

    /// <inheritdoc/>
    public Task<AuditEntry[]> HistoryAsync(ProjectId project, int cursor = 0, int limit = 50, string search =
        "",
        DateOnly? from = null, DateOnly? to = null)
    => _db.QueryAsync("""
        select at,actor,action,resource,result,channel from audit_entries
        where project_id=$1
        and ($4='' or strpos(lower(concat_ws(' ',actor,action,resource,result,channel,at)),lower($4))>0)
        and ($5::date is null or at >= $5::date::timestamp at time zone 'UTC')
        and ($6::date is null or at < $6::date::timestamp at time zone 'UTC')
        order by id desc limit $3 offset $2
        """, r => new AuditEntry(r.GetDateTime(0), r.GetString(1), r.GetString(2), r.GetString(3),
            r.GetString(4), r.GetString(5)), project.Value, cursor, limit, search, from, to);
    private static Account ReadAccount(Npgsql.NpgsqlDataReader r) => new(new(r.GetGuid(0)), r.GetString(1),
        r.GetBoolean(2), r.GetBoolean(3), r.GetInt64(4));
    /// <inheritdoc/>
    public async Task<ProjectSettings> SettingsAsync(Project project)
    {
        var links = await _db.QueryAsync("""
            select d.id::text, r.definition#>>'{Design,Name}' from dashboards d
            join dashboard_revisions r on r.project_id=d.project_id and r.dashboard_id=d.id
            and r.revision=d.published where d.project_id=$1
            union all
            select d.id::text||'/'||(p#>>'{Id,Value}'),(r.definition#>>'{Design,Name}')||' / '||(p->>'Name')
            from dashboards d join dashboard_revisions r on r.project_id=d.project_id
              and r.dashboard_id=d.id and r.revision=d.published,
              lateral jsonb_array_elements(r.definition#>'{Design,Pages}') p
            where d.project_id=$1 order by 2
            """, r => new ProjectDestination(r.GetString(0), r.GetString(1)), project.Id.Value);
        return (await _db.QueryAsync("""
            select coalesce(preferences->>'description',''),coalesce(preferences->>'landing',''),
              coalesce(preferences->>'zone','UTC'),preferences->>'request',
              greatest(settings_changed_at,(select max(at) from audit_entries where project_id=$1))
            from projects where project_id=$1
            """, r => new ProjectSettings(project.Revision,
            new(project.Name, r.GetString(0), r.GetString(1), r.GetString(2)),
            r.IsDBNull(3) ? null : r.GetString(3), r.IsDBNull(4) ? null : r.GetDateTime(4),
            [.. links]), project.Id.Value)).Single();
    }

    /// <inheritdoc/>
    public Task SaveSettingsAsync(ProjectId project, ProjectPreferences preferences, string? request) =>
        _db.ExecuteAsync("""
            update projects set preferences=jsonb_build_object('description',$2::text,'landing',$3::text,
              'zone',$4::text,'request',$5::text),settings_changed_at=now() where project_id=$1
            """, project.Value, preferences.Description, preferences.Landing, preferences.Zone, request);

    /// <inheritdoc/>
    public Task<PublicationApproval[]> ApprovalsAsync(ProjectId project) =>
        _db.QueryAsync("""
            select a.dashboard_id, a.revision
            from public_approvals a join dashboards d on d.project_id=a.project_id
                and d.id=a.dashboard_id and d.published=a.revision
            where a.project_id=$1 order by a.dashboard_id
            """, r => new PublicationApproval(new(r.GetGuid(0)), r.GetInt64(1)), project.Value);

    /// <inheritdoc/>
    public async Task ReplaceApprovalsAsync(ProjectId project, PublicSelection selection, UserId approver)
    {
        await _db.ExecuteAsync("delete from public_approvals where project_id=$1", project.Value);
        if (!selection.Publications.IsEmpty)
            await _db.ExecuteAsync("""
                insert into public_approvals(project_id,dashboard_id,revision,approved_by)
                select $1, p.id, p.rev, $2 from unnest($3::uuid[], $4::bigint[]) p(id,rev)
                """, project.Value, approver.Value,
                selection.Publications.Select(p => p.Dashboard.Value).ToArray(),
                selection.Publications.Select(p => p.Revision).ToArray());
    }

    private readonly ISql _db;
}

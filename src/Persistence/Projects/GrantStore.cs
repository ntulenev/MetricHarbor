using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Persists restricted service principals and their resource lists.
/// </summary>
public sealed class GrantStore : IGrantStore
{
    /// <summary>
    /// Connects the grant store dependencies.
    /// </summary>
    /// <param name="db">
    /// Executes parameterized statements on the current transaction.
    /// </param>
    public GrantStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<IntegrationGrant[]> ListAsync(ProjectId project,
        int offset = 0, int? limit = null, string? activeSubject = null)
    => _db.QueryAsync("""
        select id,subject,profile,expires,revoked,revision,last_used,array(select dataset_id from
        grant_datasets gd
          where gd.project_id=g.project_id and gd.grant_id=g.id order by dataset_id),author
        from integration_grants g where project_id=$1 and ($4::text is null or subject=$4 and not revoked)
        order by subject,id offset $2 limit $3::int
        """, r =>
        {
            var grant = new IntegrationGrant(new(r.GetGuid(0)), project, r.GetString(1), r.GetString(2),
                [.. r.GetFieldValue<Guid[]>(7).Select(id => new DatasetId(id))],
                r.GetDateTime(3), r.GetBoolean(4), r.GetInt64(5),
                r.IsDBNull(6) ? null : r.GetDateTime(6), new(r.GetGuid(8)));
            if (!grant.IsWellFormed())
                throw new InvalidDataException("Invalid stored service grant.");
            return grant;
        }, project.Value, offset, limit, activeSubject);

    /// <inheritdoc/>
    public async Task SaveAsync(IntegrationGrant grant, UserId user)
    {
        var p = grant.ProjectId.Value;
        var id = grant.Id.Value;
        if (grant.Revoked)
        {
            if (await _db.ExecuteAsync(
                "update integration_grants set revoked=true,revision=revision+1 where " +
                "project_id=$1 and id=$2 and revision=$3", p, id, grant.Revision - 1) != 1)
                throw new Rejection("stale_revision");
            return;
        }
        await _db.ExecuteAsync("insert into integration_grants(project_id,id,subject,profile,expires," +
            "author) values($1,$2,$3,$4,$5,$6)", p, id, grant.Subject, grant.Profile, grant.Expires,
            user.Value);
        foreach (var d in grant.Datasets)
            await _db.ExecuteAsync("insert into grant_datasets values($1,$2,$3)", p, id, d.Value);
    }

    /// <inheritdoc/>
    public Task TouchAsync(IntegrationGrant grant)
    => _db.ExecuteAsync("""
            update integration_grants set last_used=now() where project_id=$1 and id=$2
            and (last_used is null or last_used<now()-interval '1 minute')
            """,
        grant.ProjectId.Value, grant.Id.Value);

    private readonly ISql _db;
}

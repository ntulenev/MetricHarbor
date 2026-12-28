using MetricHarbor.Abstractions;
using MetricHarbor.Models;

using Npgsql;

namespace MetricHarbor.Persistence;

/// <summary>
/// Runs the versioned project operation procedures under a locked project.
/// </summary>
public sealed class WorkspaceStore : IWorkspaceStore
{
    /// <summary>
    /// Uses the connection already holding the project lock.
    /// </summary>
    /// <param name="db">
    /// Scoped transaction commands.
    /// </param>
    public WorkspaceStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public async Task<IWorkspaceResult> ExecuteAsync(ProjectId project, UserId user, WorkspaceCommand command)
    {
        var payload = WorkspaceParameters.Encode(command.Input);
        try
        {
            var query = command.Action switch
            {
                "backups" => "select backup_page($1,$2,($3::jsonb->>'offset')::int)::text",
                _ => "select workspace_run($1,$2,$3,$4::uuid,$5::jsonb)::text"
            };
            object?[] parameters = command.Input is PanelPage && command.Action == "backups"
                ? [project.Value, user.Value, payload]
                : [project.Value, user.Value, command.Action, command.Request?.Value, payload];
            var results = await _db.QueryAsync(query, r => r.GetString(0), parameters);
            return new WorkspaceProjection(results.Single());
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.RaiseException &&
            e.MessageText is "forbidden" or "invalid_request" or "stale_revision" or "not_found"
                or "batch_conflict" or "dependency" or "too_large" or "schema_conflict")
        {
            throw new Rejection(e.MessageText);
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new Rejection("batch_conflict");
        }
        catch (PostgresException e) when (e.SqlState.StartsWith("22", StringComparison.Ordinal))
        {
            throw new Rejection("invalid_request");
        }
    }

    /// <inheritdoc/>
    public async Task<SourcePair?> BeginSwitchAsync(ProjectId project, WorkspaceId request, UserId user)
    {
        var pairs = await _db.QueryAsync("""
            with claim as (
              insert into migration_switches(project_id,request_id,user_id,job_id)
              select project_id,id,user_id,(receipt->>'id')::uuid from project_requests
              where project_id=$1 and id=$2 and user_id=$3 on conflict do nothing returning job_id
            )
            select (options->>'source')::uuid,(options->>'target')::uuid,stage='live'
            from project_jobs join claim on job_id=id where project_id=$1
            """, r => new SourcePair(new(r.GetGuid(r.GetBoolean(2) ? 0 : 1)),
            new(r.GetGuid(r.GetBoolean(2) ? 1 : 0))), project.Value, request.Value, user.Value);
        return pairs.SingleOrDefault();
    }

    /// <inheritdoc/>
    public Task CheckpointAsync(ProjectId project, WorkspaceId request, UserId user) =>
        _db.ExecuteAsync("""
            update project_jobs j set options=jsonb_set(options,'{consumers}',consumer_state($1))
            from migration_switches s where s.project_id=$1 and s.request_id=$2 and s.user_id=$3
            and j.project_id=s.project_id and j.id=s.job_id
            """, project.Value, request.Value, user.Value);

    private readonly ISql _db;
}

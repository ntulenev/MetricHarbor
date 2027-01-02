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
        if (command.Input is FieldRename rename && command.Request is { } renameId)
        {
            var targets = await _db.QueryAsync("""
                select revision,array(select (f#>>'{Id,Value}')::uuid
                    from jsonb_array_elements(definition->'Fields') f)
                from datasets where project_id=$1 and id=$3
                and not exists(select from project_requests where project_id=$1 and user_id=$2 and id=$4)
                """, r => (Revision: r.GetInt64(0), Fields: r.GetFieldValue<Guid[]>(1)),
                project.Value, user.Value, rename.Dataset.Value, renameId.Value);
            foreach (var target in targets)
                rename.DemandTarget(target.Revision, target.Fields.Select(id => new FieldId(id)));
        }
        if (command.Input is DeliveryExpectation expectation &&
            command.Request is { } identity)
        {
            // A retry reads its stored receipt even if the assignee has since left.
            var assignees = await _db.QueryAsync("""
                select m.role,u.blocked,e.owner_id,coalesce(e.hours,0)
                from (select $1::uuid as project) p
                left join delivery_expectations e on e.project_id=p.project and e.dataset_id=$5
                left join memberships m on m.project_id=p.project and m.user_id=$3::uuid
                left join users u on u.id=m.user_id
                where not exists(select from project_requests where project_id=$1 and user_id=$2 and id=$4)
                """, r => (Role: r.IsDBNull(0) ? null : r.GetString(0),
                    Blocked: r.IsDBNull(1) || r.GetBoolean(1),
                    State: new DeliveryExpectationSnapshot(r.IsDBNull(2) ? null : new(r.GetGuid(2)),
                        r.GetInt32(3))),
                project.Value, user.Value, expectation.Owner?.Value, identity.Value,
                expectation.Dataset.Value);
            foreach (var assignee in assignees)
            {
                expectation.DemandCurrent(assignee.State);
                expectation.DemandOwner(assignee.Role, assignee.Blocked);
            }
        }
        if (command.Input is BackupOrder order && command.Request is { } retry)
        {
            var packages = await _db.QueryAsync("""
                select operation,stage,owner_id=$2,coalesce(expires_at>now(),false),verified_at is not null,
                    backup_access($1,$2,operation='backup' or exists(select from project_jobs source
                    where source.id=(j.options->>'source')::uuid and source.operation='backup'))
                from project_jobs j where project_id=$1 and id=$3
                and not exists(select from project_requests where project_id=$1 and user_id=$2 and id=$4)
                for update
                """, r => new RecoveryState(r.GetString(0), r.GetString(1), r.GetBoolean(2),
                    r.GetBoolean(3), r.GetBoolean(4), r.GetBoolean(5)), project.Value, user.Value,
                order.Id.Value, retry.Value);
            packages.SingleOrDefault()?.Demand(command.Action);
        }
        var job = command.Input switch
        {
            JobTransition transition => transition.Job,
            DeliveryRows rows => rows.Job,
            _ => null
        };
        if (job != null && command.Request is { } request)
        {
            var states = await _db.QueryAsync("""
                select stage,operation='migration',owner_id=$2,coalesce(result->>'differences'='0',false),
                    exists(select from project_jobs b where b.project_id=$1 and b.operation='backup'
                        and b.id=(j.options->>'backup')::uuid and b.stage='complete'
                        and b.verified_at is not null and b.expires_at>now()),
                    case when operation='migration' and stage in ('ready','staged','compared','live')
                      and $5::text in ('apply-file','compare','cutover','rollback') then
                        options->'consumers' is not distinct from
                          case when options->'consumers' ? 'projects' then consumer_state($1)
                          else migration_state($1,(options->>'source')::uuid,(options->>'target')::uuid) end
                      else true end
                from project_jobs j where project_id=$1 and id=$3 and operation in ('file','migration')
                and not exists(select from project_requests where project_id=$1 and user_id=$2 and id=$4)
                for update
                """, r => new DeliveryState(r.GetString(0), r.GetBoolean(1), r.GetBoolean(2),
                    r.GetBoolean(3), r.GetBoolean(4), r.GetBoolean(5)), project.Value, user.Value, job.Value,
                request.Value, command.Action);
            states.SingleOrDefault()?.Demand(command.Action);
        }
        if (command.Input is DeliveryPlan { Repair: { } batch } repair)
        {
            var receipts = await _db.QueryAsync("""
                select receipt-'KeyMarks' from import_batches
                where project_id=$1 and dataset_id=$2 and batch_id=$3
                """, r => System.Text.Json.JsonSerializer.Deserialize<Receipt>(r.GetString(0)),
                project.Value, repair.Target.Value, batch.Value);
            repair.DemandRepair(receipts.SingleOrDefault());
        }
        var payload = WorkspaceParameters.Encode(command.Input);
        try
        {
            var query = command.Action switch
            {
                "migration-panel" => "select migration_page($1,$2,$3::jsonb)::text",
                "health" => "select health_page($1,($3::jsonb->>'offset')::int,$2)::text",
                "backups" => """
                    with panel as materialized (
                        select backup_page($1,$2,($3::jsonb->>'offset')::int) as data
                    )
                    select jsonb_set(data,'{jobs}',coalesce((
                        select jsonb_agg(item || jsonb_build_object(
                            'imported',j.options->>'foreign' is not null) order by position)
                        from jsonb_array_elements(data->'jobs') with ordinality as jobs(item,position)
                        join project_jobs j on j.project_id=$1 and j.id=(item->>'id')::uuid
                    ),'[]'))::text from panel
                    """,
                _ => "select workspace_run($1,$2,$3,$4::uuid,$5::jsonb)::text"
            };
            object?[] parameters = command.Input is PanelPage &&
                command.Action is "backups" or "migration-panel" or "health"
                ? [project.Value, user.Value, payload]
                : [project.Value, user.Value, command.Action, command.Request?.Value, payload];
            var results = await _db.QueryAsync(query, r => r.GetString(0), parameters);
            var projection = new WorkspaceProjection(results.Single());
            if (command.Input is DeliveryPlan { Repair: { } rejected } plan &&
                projection.Identity is { } file)
            {
                // A resumed job must keep the original receipt association.
                var linked = await _db.ExecuteAsync("""
                    update project_jobs j set options=options||jsonb_build_object('repair',$4::uuid)
                    where project_id=$1 and id=$2 and operation='file' and owner_id=$5
                      and (options->>'target')::uuid=$3
                      and ((id=$6 and not options ? 'repair') or (options->>'repair')::uuid=$4)
                      and exists(select from import_batches where project_id=$1 and dataset_id=$3
                        and batch_id=$4 and receipt->>'Status'='rejected')
                    """, project.Value, file.Value, plan.Target.Value, rejected.Value, user.Value,
                    command.Request!.Value);
                if (linked != 1)
                    throw new Rejection("batch_conflict");
            }
            if (projection.Columns.Count == 1 && projection.Identity is { } id &&
                command.Action is "begin-file" or "begin-migration" or "abandon" or "takeover" or
                    "pause-upload" or "resume-upload" or "cancel-upload" or "cutover" or "rollback" or
                    "backup" or "verify" or "recover" or "expire" or "cancel" or "retry")
                return new JobReceipt(id);
            return projection;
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
            update project_jobs j set options=jsonb_set(options,'{consumers}',migration_state($1,
                (j.options->>'source')::uuid,(j.options->>'target')::uuid))
            from migration_switches s where s.project_id=$1 and s.request_id=$2 and s.user_id=$3
            and j.project_id=s.project_id and j.id=s.job_id
            """, project.Value, request.Value, user.Value);

    private readonly ISql _db;
}

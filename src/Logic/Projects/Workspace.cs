using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Coordinates role checks and durable project work.
/// </summary>
public sealed class Workspace : IWorkspace
{
    /// <summary>
    /// Binds each request to the current access and storage transaction.
    /// </summary>
    /// <param name="work">
    /// Transaction boundary.
    /// </param>
    /// <param name="access">
    /// Current membership checks.
    /// </param>
    /// <param name="store">
    /// Project task and report store.
    /// </param>
    /// <param name="data">
    /// Source schemas used to validate staged observations.
    /// </param>
    /// <param name="switcher">
    /// Coordinates publication changes with the project job.
    /// </param>
    public Workspace(IWork work, IAccess access, IWorkspaceStore store, IDataStore data,
        ISourceSwitcher switcher)
    {
        _work = work;
        _access = access;
        _store = store;
        _data = data;
        _switcher = switcher;
    }

    /// <inheritdoc/>
    public Task<IWorkspaceResult> RunAsync(Actor actor, ProjectId project, WorkspaceCommand command,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        var action = command.Action;
        var request = command.Request?.Value;
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        if (request == Guid.Empty)
            throw new Rejection("invalid_id");
        var manage = action is "grant-backup" or "revoke-backup";
        var scope = await _access.EnterAsync(actor, project, command.Writes, manage);
        WorkspaceAction.Demand(scope, action, request.HasValue);
        if (action is "inspect" or "stage")
        {
            if (command.Input is not DeliveryChunk chunk)
                throw new Rejection("invalid_request");
            var schema = await _data.GetAsync(project, chunk.Target);
            if (schema.Archived)
                throw new Rejection("archived");
            var rows = chunk.Batch.Validate(schema);
            command = command with
            {
                Input = new DeliveryRows(chunk.Target, chunk.Job, schema.Version, rows)
            };
        }
        if (command.Input is CorrectionOrder order)
        {
            var schema = await _data.GetAsync(project, order.Dataset);
            command = command with
            {
                Input = order.Validate(schema)
            };
        }
        if (command.Input is DeliveryPlan plan)
            plan.Validate();
        if (command.Input is BackupSchedule { Days: < 0 or > 365 } ||
            command.Input is DeliveryExpectation { Hours: < 0 or > 8760 } ||
            command.Input is GrantSelection selection && selection.Grants.Length is < 1 or > 100)
            throw new Rejection("invalid_request");
        var user = new UserId(Guid.Parse(scope.Actor));
        var result = await _store.ExecuteAsync(project, user, command);
        if (action is "cutover" or "rollback" && request is { } key &&
            await _store.BeginSwitchAsync(project, key, user) is { } pair)
        {
            await _switcher.SwitchAsync(project, pair);
            await _store.CheckpointAsync(project, key, user);
        }
        return result;
    }, false, token);

    private readonly ISourceSwitcher _switcher;
    private readonly IDataStore _data;
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IWorkspaceStore _store;
}

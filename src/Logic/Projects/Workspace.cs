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
        var request = command.Request;
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        command.DemandInput();
        var manage = action is "grant-backup" or "revoke-backup";
        var scope = await _access.EnterAsync(actor, project, command.Writes, manage);
        WorkspaceAction.Demand(scope, action, request != null);
        command.Validate();
        if (action is "inspect" or "stage")
        {
            if (command.Input is not DeliveryChunk chunk)
                throw new Rejection("invalid_request");
            var schema = await _data.GetAsync(project, chunk.Target);
            if (schema.Archived)
                throw new Rejection("archived");
            List<DeliveryIssue>? issues = chunk.Collect && action == "inspect" ? [] : null;
            var rows = chunk.Batch.Validate(schema, issues);
            if (issues is { Count: > 0 })
                return new DeliveryIssues([.. issues]);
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
        var user = new UserId(Guid.Parse(scope.Actor));
        var result = await _store.ExecuteAsync(project, user, command);
        if (action is "cutover" or "rollback" && request is { } key &&
            await _store.BeginSwitchAsync(project, key, user) is { } pair)
        {
            await _switcher.SwitchAsync(project, pair, user);
            await _store.CheckpointAsync(project, key, user);
        }
        return result;
    }, false, token, snapshot: !command.Writes);

    private readonly ISourceSwitcher _switcher;
    private readonly IDataStore _data;
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IWorkspaceStore _store;
}

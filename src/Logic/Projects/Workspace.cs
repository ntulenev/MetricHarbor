using System.Text.Json;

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
    public Task<string> RunAsync(Actor actor, ProjectId project, string action, Guid? request,
        string payload, CancellationToken token, DeliveryChunk? chunk = null) => _work.RunAsync(async () =>
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        if (request == Guid.Empty)
            throw new Rejection("invalid_id");
        var manage = action is "grant-backup" or "revoke-backup";
        var scope = await _access.EnterAsync(actor, project, request.HasValue, manage);
        WorkspaceAction.Demand(scope, action, request.HasValue);
        if (action is "inspect" or "stage")
        {
            if (chunk == null)
                throw new Rejection("invalid_request");
            var schema = await _data.GetAsync(project, chunk.Target);
            if (schema.Archived)
                throw new Rejection("archived");
            var rows = chunk.Batch.Validate(schema);
            payload = JsonSerializer.Serialize(new
            {
                target = chunk.Target.Value,
                job = chunk.Job,
                schema = schema.Version,
                rows = rows.Select(r => new { at = r.ObservedAt, key = r.RowKey, data = r.Values })
            });
        }
        var user = new UserId(Guid.Parse(scope.Actor));
        var result = await _store.ExecuteAsync(project, user, action, request, payload);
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

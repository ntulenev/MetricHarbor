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
    public Workspace(IWork work, IAccess access, IWorkspaceStore store)
    {
        _work = work;
        _access = access;
        _store = store;
    }

    /// <inheritdoc/>
    public Task<string> RunAsync(Actor actor, ProjectId project, string action, Guid? request,
        string payload, CancellationToken token) => _work.RunAsync(async () =>
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        if (request == Guid.Empty)
            throw new Rejection("invalid_id");
        var manage = action is "grant-backup" or "revoke-backup";
        var scope = await _access.EnterAsync(actor, project, request.HasValue, manage);
        WorkspaceAction.Demand(scope, action, request.HasValue);
        return await _store.ExecuteAsync(project, new(Guid.Parse(scope.Actor)), action, request, payload);
    }, false, token);

    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IWorkspaceStore _store;
}

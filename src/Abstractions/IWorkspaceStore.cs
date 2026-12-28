using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists operation receipts and returns scoped reports.
/// </summary>
public interface IWorkspaceStore
{
    /// <summary>
    /// Executes one validated operation in the current transaction.
    /// </summary>
    /// <param name="project">
    /// Project that owns these records.
    /// </param>
    /// <param name="user">
    /// Local account initiating the request.
    /// </param>
    /// <param name="command">
    /// Typed operation and caller-provided retry key.
    /// </param>
    /// <returns>
    /// Operation result with no secrets or unrequested data.
    /// </returns>
    Task<IWorkspaceResult> ExecuteAsync(ProjectId project, UserId user, WorkspaceCommand command);

    /// <summary>
    /// Claims a source change once inside the current project transaction.
    /// </summary>
    /// <param name="project">
    /// Locked project.
    /// </param>
    /// <param name="request">
    /// Unique command identity.
    /// </param>
    /// <param name="user">
    /// Account performing this operation.
    /// </param>
    /// <returns>
    /// The binding to change, or null on replay.
    /// </returns>
    Task<SourcePair?> BeginSwitchAsync(ProjectId project, WorkspaceId request, UserId user);

    /// <summary>
    /// Records the publication state required for a safe reversal.
    /// </summary>
    /// <param name="project">
    /// Locked project.
    /// </param>
    /// <param name="request">
    /// Unique command identity.
    /// </param>
    /// <param name="user">
    /// Account performing this operation.
    /// </param>
    /// <returns>
    /// Completion of the checkpoint.
    /// </returns>
    Task CheckpointAsync(ProjectId project, WorkspaceId request, UserId user);
}

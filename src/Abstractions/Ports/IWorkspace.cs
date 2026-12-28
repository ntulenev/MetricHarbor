using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Application boundary for project operations and status views.
/// </summary>
public interface IWorkspace
{
    /// <summary>
    /// Reads a status report or records a request under the current project lock.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project that owns these records.
    /// </param>
    /// <param name="command">
    /// Typed operation and caller-provided retry key.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// The safe operation report.
    /// </returns>
    Task<IWorkspaceResult> RunAsync(Actor actor, ProjectId project, WorkspaceCommand command,
        CancellationToken token);
}

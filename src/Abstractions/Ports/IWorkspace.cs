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
    /// <param name="action">
    /// Requested workspace operation.
    /// </param>
    /// <param name="request">
    /// Caller-supplied retry identity.
    /// </param>
    /// <param name="payload">
    /// Validated operation parameters.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="chunk">
    /// Optional typed batch for inspection or staging.
    /// </param>
    /// <returns>
    /// The safe operation report.
    /// </returns>
    Task<string> RunAsync(Actor actor, ProjectId project, string action, Guid? request, string payload,
        CancellationToken token, DeliveryChunk? chunk = null);
}

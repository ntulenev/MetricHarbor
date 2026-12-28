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
    /// <param name="action">
    /// Requested workspace operation.
    /// </param>
    /// <param name="request">
    /// Caller-supplied retry identity.
    /// </param>
    /// <param name="payload">
    /// Validated operation parameters.
    /// </param>
    /// <returns>
    /// Operation result with no secrets or unrequested data.
    /// </returns>
    Task<string> ExecuteAsync(ProjectId project, UserId user, string action, Guid? request, string payload);
}

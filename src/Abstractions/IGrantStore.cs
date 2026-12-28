using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists restricted service principals and their resource lists.
/// </summary>
public interface IGrantStore
{
    /// <summary>
    /// Queries the current project bindings.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="offset">
    /// Number of accessible records to skip in stable display order.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return, or null for an unbounded internal operation.
    /// </param>
    /// <param name="activeSubject">
    /// Service identity whose active binding is required. Omit for grant management.
    /// </param>
    /// <returns>
    /// Service grants.
    /// </returns>
    Task<IntegrationGrant[]> ListAsync(ProjectId project,
        int offset = 0, int? limit = null, string? activeSubject = null);

    /// <summary>
    /// Issues or permanently revokes one grant.
    /// </summary>
    /// <param name="grant">
    /// Service permission.
    /// </param>
    /// <param name="user">
    /// Account identity.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task SaveAsync(IntegrationGrant grant, UserId user);

    /// <summary>
    /// Records successful service use.
    /// </summary>
    /// <param name="grant">
    /// Service permission.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task TouchAsync(IntegrationGrant grant);
}

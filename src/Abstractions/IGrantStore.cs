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
    /// <returns>
    /// Service grants.
    /// </returns>
    Task<IntegrationGrant[]> ListAsync(ProjectId project);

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

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Authorizes requests against current membership inside a transaction.
/// </summary>
public interface IAccess
{
    /// <summary>
    /// Checks current account status.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <returns>
    /// Account information.
    /// </returns>
    Task<Account> AccountAsync(Actor actor);

    /// <summary>
    /// Locks project state and checks basic visibility.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="write">
    /// Whether to lock for writing.
    /// </param>
    /// <param name="management">
    /// Management.
    /// </param>
    /// <returns>
    /// Effective project authority.
    /// </returns>
    Task<Scope> EnterAsync(Actor actor, ProjectId project, bool write, bool management);
}

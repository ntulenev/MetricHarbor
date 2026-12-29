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
    /// Resolves read permissions in the reporting transaction for dashboard and metric queries.
    /// </summary>
    /// <param name="actor">
    /// Authenticated caller or public visitor.
    /// </param>
    /// <param name="project">
    /// Requested project or visitor address.
    /// </param>
    /// <returns>
    /// Read authority including any restrictions on visible datasets.
    /// </returns>
    Task<ReportScope> ReportAsync(Actor actor, ProjectId project);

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

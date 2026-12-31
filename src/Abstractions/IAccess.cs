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
    /// Requires an interactive member of an active project for member-only snapshot reads.
    /// </summary>
    /// <param name="actor">
    /// Caller whose identity and role must be checked in the current transaction.
    /// </param>
    /// <param name="project">
    /// Project containing the member's dashboard.
    /// </param>
    /// <returns>
    /// Local account identifier for personal selections and favorites.
    /// </returns>
    Task<UserId> ReadMemberAsync(Actor actor, ProjectId project);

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

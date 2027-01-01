using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Manages the project directory and administrator assignments.
/// </summary>
public interface IDirectoryService
{
    /// <summary>
    /// Lists only direct memberships, without portal administrator expansion.
    /// </summary>
    /// <param name="actor">
    /// Signed-in member.
    /// </param>
    /// <param name="offset">
    /// Memberships to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum page size.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// One page of member projects.
    /// </returns>
    Task<ProjectInfo[]> PortfolioAsync(Actor actor, int offset, int limit, CancellationToken token);

    /// <summary>
    /// Checks a browser identity.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Current account.
    /// </returns>
    Task<Account> MeAsync(Actor actor, CancellationToken token);

    /// <summary>
    /// Lists accessible projects.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="offset">
    /// Number of accessible records to skip in stable display order.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return, or null for an unbounded internal operation.
    /// </param>
    /// <param name="project">
    /// Optional project to look up with the same access rules as the directory.
    /// </param>
    /// <param name="slug">
    /// Optional stable address code to resolve within the visible directory.
    /// </param>
    /// <returns>
    /// Visible summaries.
    /// </returns>
    Task<ProjectInfo[]> ListAsync(Actor actor, CancellationToken token,
        int offset = 0, int? limit = null, ProjectId? project = null, ProjectSlug? slug = null);

    /// <summary>
    /// Looks up registered users for role assignment.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="lookup">
    /// Exact registered identity when looking up a potential member.
    /// </param>
    /// <returns>
    /// Directory entries.
    /// </returns>
    Task<Account[]> UsersAsync(Actor actor, ProjectId? project, CancellationToken token,
        UserId? lookup = null);

    /// <summary>
    /// Blocks an account after checking every affected project.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="user">
    /// Account identity.
    /// </param>
    /// <param name="blocked">
    /// Block flag.
    /// </param>
    /// <param name="expected">
    /// Version expected by the caller.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Updated account.
    /// </returns>
    Task<Account> BlockAsync(Actor actor, UserId user, bool blocked, long expected, CancellationToken token);

    /// <summary>
    /// Creates a project with an active owner.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="slug">
    /// Stable address.
    /// </param>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="admin">
    /// First project administrator.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Created project.
    /// </returns>
    Task<Project> CreateAsync(Actor actor, ProjectSlug slug, string name, UserId admin,
        CancellationToken token);

    /// <summary>
    /// Changes membership or project settings.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="user">
    /// Account identity.
    /// </param>
    /// <param name="role">
    /// Requested permission.
    /// </param>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="archived">
    /// Archive flag.
    /// </param>
    /// <param name="expected">
    /// Version expected by the caller.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// New state.
    /// </returns>
    Task<Project> ChangeAsync(Actor actor, ProjectId project, UserId? user, string? role, string? name,
        bool? archived, long expected, CancellationToken token);

    /// <summary>
    /// Reads the name of an active project that permits anonymous viewing.
    /// </summary>
    /// <param name="project">
    /// Project requested by the visitor.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Public display name.
    /// </returns>
    Task<string> PublicNameAsync(ProjectId project, CancellationToken token);

    /// <summary>
    /// Hands an existing administrator assignment to an active replacement.
    /// </summary>
    /// <param name="actor">
    /// Portal operator.
    /// </param>
    /// <param name="project">
    /// Project being transferred.
    /// </param>
    /// <param name="outgoing">
    /// Departing administrator.
    /// </param>
    /// <param name="replacement">
    /// Account accepting responsibility.
    /// </param>
    /// <param name="expected">
    /// Last observed project revision.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// New revision of the project.
    /// </returns>
    Task<long> HandoverAsync(Actor actor, ProjectId project, UserId outgoing, UserId replacement,
        long expected, CancellationToken token);

    /// <summary>
    /// Changes anonymous access to published dashboards and metrics.
    /// </summary>
    /// <param name="actor">
    /// Verified administrator.
    /// </param>
    /// <param name="project">
    /// Project whose access is changing.
    /// </param>
    /// <param name="enabled">
    /// Whether to allow visitors.
    /// </param>
    /// <param name="expected">
    /// Last observed project revision.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Updated project.
    /// </returns>
    Task<Project> SetAnonymousViewerAsync(Actor actor, ProjectId project, bool enabled, long expected,
        CancellationToken token);

    /// <summary>
    /// Reads the project roster.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Current assignments.
    /// </returns>
    Task<Project> MembersAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Reads the project audit trail.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="cursor">
    /// Zero-based offset.
    /// </param>
    /// <param name="limit">
    /// Maximum result size.
    /// </param>
    /// <param name="search">
    /// Literal text to find in the audit record.
    /// </param>
    /// <param name="from">
    /// First included UTC day.
    /// </param>
    /// <param name="to">
    /// First excluded UTC day.
    /// </param>
    /// <returns>
    /// Safe operation details.
    /// </returns>
    Task<AuditEntry[]> AuditAsync(Actor actor, ProjectId project, CancellationToken token, int cursor = 0,
        int limit = 50, string search = "",
        DateOnly? from = null, DateOnly? to = null);

    /// <summary>
    /// Reads settings or submits a revision-checked preference change.
    /// </summary>
    /// <param name="actor">
    /// Verified administrator.
    /// </param>
    /// <param name="project">
    /// Project being configured.
    /// </param>
    /// <param name="value">
    /// New choices or null to read.
    /// </param>
    /// <param name="expected">
    /// Project revision for writes.
    /// </param>
    /// <param name="token">
    /// Client cancellation signal.
    /// </param>
    /// <returns>
    /// Latest preferences, pending name and targets.
    /// </returns>
    Task<ProjectSettings> SettingsAsync(Actor actor, ProjectId project, ProjectPreferences? value,
        long expected, CancellationToken token);

    /// <summary>
    /// Lists, previews or replaces the public dashboard selection.
    /// </summary>
    /// <param name="actor">
    /// Signed-in project administrator.
    /// </param>
    /// <param name="project">
    /// Project identity.
    /// </param>
    /// <param name="selection">
    /// Requested selection or null to list current approvals.
    /// </param>
    /// <param name="expected">
    /// Version of the reviewed project when requesting changes.
    /// </param>
    /// <param name="save">
    /// Persist the reviewed selection and record the actor.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Current approvals or visitor-safe preview.
    /// </returns>
    Task<PublicReview> SharingAsync(Actor actor, ProjectId project, PublicSelection? selection,
        long expected, bool save, CancellationToken token);
}

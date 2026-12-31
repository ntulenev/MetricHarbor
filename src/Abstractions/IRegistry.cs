using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Stores the portal directory, membership and append-only action log.
/// </summary>
public interface IRegistry
{
    /// <summary>
    /// Registers an identity or reads its current rights.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="bootstrap">
    /// Bootstrap.
    /// </param>
    /// <returns>
    /// Local directory entry.
    /// </returns>
    Task<Account> IdentifyAsync(Actor actor, bool bootstrap);

    /// <summary>
    /// Looks up one caller's local identity, role and access flags in the current reporting snapshot.
    /// </summary>
    /// <param name="actor">
    /// Interactive caller whose identity must still be active.
    /// </param>
    /// <param name="project">
    /// Project whose membership determines access.
    /// </param>
    /// <returns>
    /// Current access facts, or null when the normal project access path must be used.
    /// </returns>
    Task<(UserId User, bool Blocked, bool Archived, string? Role)?> MembershipAsync(Actor actor,
        ProjectId project);

    /// <summary>
    /// Lists assignable identities.
    /// </summary>
    /// <returns>
    /// Registered users.
    /// </returns>
    Task<Account[]> UsersAsync();

    /// <summary>
    /// Changes the status of an account with concurrency protection.
    /// </summary>
    /// <param name="user">
    /// Account identity.
    /// </param>
    /// <param name="blocked">
    /// Block flag.
    /// </param>
    /// <param name="expected">
    /// Version expected by the caller.
    /// </param>
    /// <param name="administrator">
    /// Installation administrator making the change.
    /// </param>
    /// <param name="channel">
    /// Authenticated channel for the audit record.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task BlockAsync(UserId user, bool blocked, long expected, UserId administrator, string channel);

    /// <summary>
    /// Projects visible to the account.
    /// </summary>
    /// <param name="account">
    /// Authenticated account.
    /// </param>
    /// <param name="offset">
    /// Number of accessible records to skip in stable display order.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return, or null for an unbounded internal operation.
    /// </param>
    /// <param name="project">
    /// Restrict the visible directory to this project before pagination.
    /// </param>
    /// <param name="slug">
    /// Optional stable address code to resolve within the visible directory.
    /// </param>
    /// <returns>
    /// Project summaries.
    /// </returns>
    Task<ProjectInfo[]> ListAsync(Account account,
        int offset = 0, int? limit = null, ProjectId? project = null, ProjectSlug? slug = null);

    /// <summary>
    /// Reads the roster under a project lock.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="write">
    /// Whether to lock for writing.
    /// </param>
    /// <returns>
    /// Validated project.
    /// </returns>
    Task<Project> LoadAsync(ProjectId project, bool write);

    /// <summary>
    /// Resolves and locks the current visitor address for this read.
    /// </summary>
    /// <param name="address">
    /// Public project address.
    /// </param>
    /// <returns>
    /// Currently shared project.
    /// </returns>
    Task<Project> LoadSharedAsync(ProjectId address);

    /// <summary>
    /// Persists project metadata and the accepted roster in one transaction.
    /// </summary>
    /// <param name="state">
    /// Current project state.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task SaveAsync(Project state);

    /// <summary>
    /// Records safe metadata about an operation.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="action">
    /// Operation name.
    /// </param>
    /// <param name="resource">
    /// Resource reference.
    /// </param>
    /// <param name="result">
    /// Outcome code.
    /// </param>
    /// <param name="channel">
    /// Request channel.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task AuditAsync(ProjectId project, string actor, string action, string resource, string result,
        string channel);

    /// <summary>
    /// Returns the project log in reverse time order.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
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
    /// Audit records.
    /// </returns>
    Task<AuditEntry[]> HistoryAsync(ProjectId project, int cursor = 0, int limit = 50, string search = "",
        DateOnly? from = null, DateOnly? to = null);

    /// <summary>
    /// Reads preferences and the current published destination list.
    /// </summary>
    /// <param name="project">
    /// Locked project state.
    /// </param>
    /// <returns>
    /// Current settings and revision.
    /// </returns>
    Task<ProjectSettings> SettingsAsync(Project project);

    /// <summary>
    /// Persists display preferences within the roster transaction.
    /// </summary>
    /// <param name="project">
    /// Target project.
    /// </param>
    /// <param name="preferences">
    /// Validated display choices.
    /// </param>
    /// <param name="request">
    /// Pending name proposed by a project administrator.
    /// </param>
    /// <returns>
    /// Completion of the settings update.
    /// </returns>
    Task SaveSettingsAsync(ProjectId project, ProjectPreferences preferences, string? request);

    /// <summary>
    /// Returns only approvals that still match the active publication.
    /// </summary>
    /// <param name="project">
    /// Project identity.
    /// </param>
    /// <returns>
    /// Accessible publication revisions in dashboard order.
    /// </returns>
    Task<PublicationApproval[]> ApprovalsAsync(ProjectId project);

    /// <summary>
    /// Replaces the set of approvals under the project lock.
    /// </summary>
    /// <param name="project">
    /// Project identity.
    /// </param>
    /// <param name="selection">
    /// Validated publication pins.
    /// </param>
    /// <param name="approver">
    /// Administrator confirming the set.
    /// </param>
    /// <returns>
    /// Completion of the update.
    /// </returns>
    Task ReplaceApprovalsAsync(ProjectId project, PublicSelection selection, UserId approver);
}

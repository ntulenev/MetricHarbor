using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists project delivery schedules and reads calendar coverage.
/// </summary>
public interface IQualityStore
{
    /// <summary>
    /// Reads the source schedule and unsettled periods in a portfolio snapshot.
    /// </summary>
    /// <param name="schema">
    /// Authorized metric source.
    /// </param>
    /// <param name="from">
    /// First local date.
    /// </param>
    /// <param name="to">
    /// Exclusive end date.
    /// </param>
    /// <returns>
    /// Current assessment and periods needing verification, or no schedule.
    /// </returns>
    Task<DeliveryEvidence?> EvidenceAsync(Dataset schema, DateOnly from, DateOnly to);

    /// <summary>
    /// Queues earlier periods atomically with the change to the monitoring boundary.
    /// </summary>
    /// <param name="schema">
    /// Authorized dataset.
    /// </param>
    /// <param name="periods">
    /// Consecutive starts before the previous first period.
    /// </param>
    /// <returns>
    /// Completion of the queue update.
    /// </returns>
    Task ExtendAsync(Dataset schema, System.Collections.Immutable.ImmutableArray<DateOnly> periods);

    /// <summary>
    /// Reads public fields of lifecycle changes after filtering by the current grant.
    /// </summary>
    /// <param name="scope">
    /// Authorized project and dataset scope.
    /// </param>
    /// <param name="cursor">
    /// Last delivered event identifier.
    /// </param>
    /// <param name="limit">
    /// Maximum number of authorized records.
    /// </param>
    /// <returns>
    /// Ordered notification events.
    /// </returns>
    Task<QualityEvent[]> EventsAsync(ReportScope scope, long cursor, int limit);

    /// <summary>
    /// Selects projects with due windows or changed data.
    /// </summary>
    /// <returns>
    /// Active projects requiring review.
    /// </returns>
    Task<ProjectId[]> DueAsync();

    /// <summary>
    /// Consumes queued changes under the project lock.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="dataset">
    /// Monitored dataset.
    /// </param>
    /// <param name="discard">
    /// Clear all queued periods after rule replacement.
    /// </param>
    /// <returns>
    /// Periods to evaluate.
    /// </returns>
    Task<DateOnly[]> ChangedAsync(ProjectId project, DatasetId dataset, bool discard);

    /// <summary>
    /// Reads the unique finding for a period.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="dataset">
    /// Monitored dataset.
    /// </param>
    /// <param name="revision">
    /// Rule revision.
    /// </param>
    /// <param name="start">
    /// First local date.
    /// </param>
    /// <returns>
    /// Matching finding or null.
    /// </returns>
    Task<QualityIssue?> CurrentAsync(ProjectId project, DatasetId dataset, long revision, DateOnly start);

    /// <summary>
    /// Reads a finding in the current project.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="id">
    /// Issue identifier.
    /// </param>
    /// <returns>
    /// Current issue.
    /// </returns>
    Task<QualityIssue> FindAsync(ProjectId project, QualityIssueId id);

    /// <summary>
    /// Reads unresolved issues for a replaced schedule.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="dataset">
    /// Monitored dataset.
    /// </param>
    /// <returns>
    /// Active issues.
    /// </returns>
    Task<QualityIssue[]> OutstandingAsync(ProjectId project, DatasetId dataset);

    /// <summary>
    /// Reads recent issues in state order.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="closed">
    /// Include only resolved or retired issues.
    /// </param>
    /// <param name="offset">
    /// Number of records to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return.
    /// </param>
    /// <returns>
    /// Visible findings.
    /// </returns>
    Task<QualityIssue[]> IssuesAsync(ProjectId project, bool closed, int offset, int limit);

    /// <summary>
    /// Lists private changes on one issue.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="id">
    /// Issue identifier.
    /// </param>
    /// <param name="offset">
    /// Number of records to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return.
    /// </param>
    /// <returns>
    /// Most recent changes first.
    /// </returns>
    Task<QualityHistory[]> HistoryAsync(ProjectId project, QualityIssueId id, int offset, int limit);

    /// <summary>
    /// Persists the finding and its event together.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="issue">
    /// Result of the transition.
    /// </param>
    /// <param name="kind">
    /// Event name.
    /// </param>
    /// <param name="user">
    /// Author for manual actions.
    /// </param>
    /// <param name="note">
    /// Optional private note.
    /// </param>
    /// <returns>
    /// A task that completes after the operation.
    /// </returns>
    Task RecordAsync(ProjectId project, QualityIssue issue, string kind, UserId? user, string? note);

    /// <summary>
    /// Tests current membership and account state.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="user">
    /// Proposed assignee.
    /// </param>
    /// <returns>
    /// True for an active editor or administrator.
    /// </returns>
    Task<bool> EligibleAsync(ProjectId project, UserId user);

    /// <summary>
    /// Reads current reporting windows and assessment queues in one snapshot.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <returns>
    /// Monitoring boundaries and pending counts alongside each schedule.
    /// </returns>
    Task<DeliveryProgress[]> ProgressAsync(ProjectId project);

    /// <summary>
    /// Reads schedules within a project.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <returns>
    /// Configured schedules.
    /// </returns>
    Task<DeliverySchedule[]> RulesAsync(ProjectId project);

    /// <summary>
    /// Persists a checked schedule.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="schedule">
    /// Current rule and latest result.
    /// </param>
    /// <param name="next">
    /// First future deadline or null for a disabled rule.
    /// </param>
    /// <returns>
    /// A task that completes after the operation.
    /// </returns>
    Task SaveAsync(ProjectId project, DeliverySchedule schedule, DateTime? next);

    /// <summary>
    /// Reads counts, required groups and the associated delivery.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="dataset">
    /// Target dataset.
    /// </param>
    /// <param name="rule">
    /// Coverage requirements.
    /// </param>
    /// <param name="window">
    /// Half-open UTC interval.
    /// </param>
    /// <returns>
    /// Evidence for the reporting window.
    /// </returns>
    Task<WindowCoverage> CoverageAsync(ProjectId project, DatasetId dataset, DeliveryRule rule,
        ReportingWindow window);
}

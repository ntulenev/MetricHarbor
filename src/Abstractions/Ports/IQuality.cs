using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Manages private calendar checks for project datasets.
/// </summary>
public interface IQuality
{
    /// <summary>
    /// Extends monitoring under the reviewed rule to include earlier reporting periods.
    /// </summary>
    /// <param name="actor">
    /// Project administrator.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="dataset">
    /// Dataset to check.
    /// </param>
    /// <param name="from">
    /// First requested local date.
    /// </param>
    /// <param name="expected">
    /// Reviewed rule revision.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Number of newly queued periods.
    /// </returns>
    Task<int> ExtendAsync(Actor actor, ProjectId project, DatasetId dataset, DateOnly from, long expected,
        CancellationToken token);

    /// <summary>
    /// Opens a specific inbox finding after checking operator access.
    /// </summary>
    /// <param name="actor">
    /// Current operator.
    /// </param>
    /// <param name="project">
    /// Project owning the inbox.
    /// </param>
    /// <param name="id">
    /// Requested finding.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Current state, including subsequent resolution.
    /// </returns>
    Task<QualityIssue> FindAsync(Actor actor, ProjectId project, QualityIssueId id, CancellationToken token);

    /// <summary>
    /// Reads the monitoring feed without exposing internal triage.
    /// </summary>
    /// <param name="actor">
    /// Member or monitoring service.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="cursor">
    /// Last accepted event identifier.
    /// </param>
    /// <param name="limit">
    /// Page size.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Visible events and a safe continuation cursor.
    /// </returns>
    Task<QualityFeed> EventsAsync(Actor actor, ProjectId project, long cursor, int limit,
        CancellationToken token);

    /// <summary>
    /// Checks projects with scheduled or changed periods.
    /// </summary>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// A task that completes after the operation.
    /// </returns>
    Task ScanAsync(CancellationToken token);

    /// <summary>
    /// Checks due periods and changed data on request.
    /// </summary>
    /// <param name="actor">
    /// Authenticated member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Latest schedules.
    /// </returns>
    Task<DeliverySchedule[]> CheckAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Lists active or historical issues.
    /// </summary>
    /// <param name="actor">
    /// Authenticated member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="closed">
    /// Select resolved or retired issues.
    /// </param>
    /// <param name="offset">
    /// Number of records to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Current page of issues.
    /// </returns>
    Task<QualityIssue[]> IssuesAsync(Actor actor, ProjectId project, bool closed, int offset, int limit,
        CancellationToken token);

    /// <summary>
    /// Reads private history under editor permissions.
    /// </summary>
    /// <param name="actor">
    /// Authenticated member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="id">
    /// Issue to inspect.
    /// </param>
    /// <param name="offset">
    /// Number of records to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Current page of events.
    /// </returns>
    Task<QualityHistory[]> HistoryAsync(Actor actor, ProjectId project, QualityIssueId id, int offset,
        int limit, CancellationToken token);

    /// <summary>
    /// Records a triage action on an open issue.
    /// </summary>
    /// <param name="actor">
    /// Authenticated member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="id">
    /// Issue to update.
    /// </param>
    /// <param name="input">
    /// Requested transition.
    /// </param>
    /// <param name="expected">
    /// Version reviewed by the editor.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Updated issue.
    /// </returns>
    Task<QualityIssue> ChangeAsync(Actor actor, ProjectId project, QualityIssueId id, IssueChange input,
        long expected, CancellationToken token);

    /// <summary>
    /// Lists configured checks visible in project health.
    /// </summary>
    /// <param name="actor">
    /// Authenticated member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Configured schedules.
    /// </returns>
    Task<DeliverySchedule[]> RulesAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Replaces a calendar rule and evaluates the latest due period.
    /// </summary>
    /// <param name="actor">
    /// Authenticated member.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="dataset">
    /// Target dataset.
    /// </param>
    /// <param name="rule">
    /// Requested coverage.
    /// </param>
    /// <param name="expected">
    /// Current schedule revision.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Updated schedule.
    /// </returns>
    Task<DeliverySchedule> ConfigureAsync(Actor actor, ProjectId project, DatasetId dataset,
        DeliveryRule rule, long expected, CancellationToken token);
}

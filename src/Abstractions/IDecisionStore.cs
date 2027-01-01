using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Stores immutable revisions and queries them through current report visibility.
/// </summary>
public interface IDecisionStore
{
    /// <summary>
    /// Appends one revision in the same transaction as the audit entry.
    /// </summary>
    /// <param name="decision">
    /// New revision in the locked project.
    /// </param>
    /// <returns>
    /// Completion of the write.
    /// </returns>
    Task AppendAsync(ReportDecision decision);

    /// <summary>
    /// Filters retained published sources before returning a page.
    /// </summary>
    /// <param name="project">
    /// Workspace to authorize.
    /// </param>
    /// <param name="now">
    /// Time used for expiry checks.
    /// </param>
    /// <param name="search">
    /// Optional filters on current work.
    /// </param>
    /// <param name="history">
    /// Decision to list revisions for, or null for current work.
    /// </param>
    /// <param name="window">
    /// Validated cursor and page size.
    /// </param>
    /// <returns>
    /// Current decisions or historical revisions.
    /// </returns>
    Task<DecisionPage> ListAsync(ProjectId project, DateTime now, DecisionSearch search,
        DecisionId? history, (int Cursor, int Limit) window);
}

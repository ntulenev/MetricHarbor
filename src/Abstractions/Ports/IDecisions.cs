using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Handles private follow-up work for retained reports.
/// </summary>
public interface IDecisions
{
    /// <summary>
    /// Records a decision on a specific published reading.
    /// </summary>
    /// <param name="actor">
    /// Signed-in member.
    /// </param>
    /// <param name="project">
    /// Workspace to authorize.
    /// </param>
    /// <param name="input">
    /// Proposed editorial operation.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Authorized decision revision.
    /// </returns>
    Task<ReportDecision> RecordAsync(Actor actor, ProjectId project,
        DecisionRequest input, CancellationToken token);

    /// <summary>
    /// Applies a revision after checking the role and assignment.
    /// </summary>
    /// <param name="actor">
    /// Signed-in member.
    /// </param>
    /// <param name="project">
    /// Workspace to authorize.
    /// </param>
    /// <param name="id">
    /// Decision within this project.
    /// </param>
    /// <param name="input">
    /// Proposed editorial operation.
    /// </param>
    /// <param name="expected">
    /// Revision the editor reviewed.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Authorized decision revision.
    /// </returns>
    Task<ReportDecision> ChangeAsync(Actor actor, ProjectId project,
        DecisionId id, DecisionChange input, long expected, CancellationToken token);

    /// <summary>
    /// Returns the latest visible revision.
    /// </summary>
    /// <param name="actor">
    /// Signed-in member.
    /// </param>
    /// <param name="project">
    /// Workspace to authorize.
    /// </param>
    /// <param name="id">
    /// Decision within this project.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Authorized decision revision.
    /// </returns>
    Task<ReportDecision> ReadAsync(Actor actor, ProjectId project,
        DecisionId id, CancellationToken token);

    /// <summary>
    /// Lists matching visible decisions and counts them before paging.
    /// </summary>
    /// <param name="actor">
    /// Signed-in member.
    /// </param>
    /// <param name="project">
    /// Workspace to authorize.
    /// </param>
    /// <param name="search">
    /// Optional filters on current work.
    /// </param>
    /// <param name="window">
    /// Validated cursor and page size.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Visible revisions and pagination.
    /// </returns>
    Task<DecisionPage> ListAsync(Actor actor, ProjectId project,
        DecisionSearch search, (int Cursor, int Limit) window, CancellationToken token);

    /// <summary>
    /// Lists a visible decision’s history with newest revisions first.
    /// </summary>
    /// <param name="actor">
    /// Signed-in member.
    /// </param>
    /// <param name="project">
    /// Workspace to authorize.
    /// </param>
    /// <param name="id">
    /// Decision within this project.
    /// </param>
    /// <param name="window">
    /// Validated cursor and page size.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Visible revisions and pagination.
    /// </returns>
    Task<DecisionPage> HistoryAsync(Actor actor, ProjectId project,
        DecisionId id, (int Cursor, int Limit) window, CancellationToken token);
}

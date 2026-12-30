using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Stores project proposals separately from the dashboard revision history.
/// </summary>
public interface IProposalStore
{
    /// <summary>
    /// Loads published pins and matching source revisions in one query.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="input">
    /// Proposed design.
    /// </param>
    /// <param name="allowed">
    /// Permitted datasets.
    /// </param>
    /// <returns>
    /// Eligible current bindings in stable order.
    /// </returns>
    Task<(MetricDefinition Metric, ProposalSource Source)[]> ResolveAsync(ProjectId project,
        ProposalDefinition input, IReadOnlyCollection<DatasetId> allowed);

    /// <summary>
    /// Looks up a request in the project.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="id">
    /// Submission key.
    /// </param>
    /// <returns>
    /// The stored proposal when present.
    /// </returns>
    Task<DashboardProposal?> FindAsync(ProjectId project, ProposalId id);

    /// <summary>
    /// Adds a pending request.
    /// </summary>
    /// <param name="proposal">
    /// New immutable snapshot.
    /// </param>
    /// <returns>
    /// A task that completes after the operation.
    /// </returns>
    Task InsertAsync(DashboardProposal proposal);

    /// <summary>
    /// Loads a bounded page with latest publisher details.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="cursor">
    /// Number of results to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum results.
    /// </param>
    /// <returns>
    /// Private summaries.
    /// </returns>
    Task<ProposalSummary[]> ListAsync(ProjectId project, int cursor, int limit);

    /// <summary>
    /// Persists a single review transition.
    /// </summary>
    /// <param name="proposal">
    /// Next revision.
    /// </param>
    /// <returns>
    /// A task that completes after the operation.
    /// </returns>
    Task UpdateAsync(DashboardProposal proposal);
}

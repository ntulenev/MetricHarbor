using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Coordinates isolated authoring and review.
/// </summary>
public interface IProposals
{
    /// <summary>
    /// Lists published versions in the authoring grant.
    /// </summary>
    /// <param name="actor">
    /// Calling identity.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="cursor">
    /// Number of results to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum results.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Permitted versions for projection.
    /// </returns>
    Task<MetricDefinition[]> MetricsAsync(Actor actor, ProjectId project, int cursor, int limit,
        CancellationToken token);

    /// <summary>
    /// Validates a design and saves a pending proposal only for a keyed submission.
    /// </summary>
    /// <param name="actor">
    /// Calling identity.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="id">
    /// Submission key.
    /// </param>
    /// <param name="input">
    /// Proposed design.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Resolved design and state for the author receipt.
    /// </returns>
    Task<(Dashboard Design, string State)> ProposeAsync(Actor actor, ProjectId project,
        ProposalId? id, ProposalDefinition input, CancellationToken token);
}

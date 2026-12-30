using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// A proposed design that remains isolated from dashboards until adoption.
/// </summary>
/// <param name="Id">
/// Project request key.
/// </param>
/// <param name="Grant">
/// Original authoring grant.
/// </param>
/// <param name="Subject">
/// Authoring identity.
/// </param>
/// <param name="Submitted">
/// Submission time in UTC.
/// </param>
/// <param name="Input">
/// Normalized proposal.
/// </param>
/// <param name="Candidate">
/// Unpublished design with stable identities.
/// </param>
/// <param name="Original">
/// Source state at submission.
/// </param>
/// <param name="Revision">
/// Concurrency token.
/// </param>
/// <param name="State">
/// Review outcome.
/// </param>
public sealed record DashboardProposal(ProposalId Id, IntegrationId Grant, string Subject,
    DateTime Submitted, ProposalDefinition Input, Dashboard Candidate,
    ImmutableArray<ProposalSource> Original, long Revision, string State)
{
    /// <summary>
    /// Accepts an identical retry only from the original author.
    /// </summary>
    /// <param name="grant">
    /// Authenticated grant.
    /// </param>
    /// <param name="input">
    /// Retried input.
    /// </param>
    public void RequireReplay(IntegrationId grant, ProposalDefinition input)
    {
        if (grant != Grant || input.Format != Input.Format || input.Name != Input.Name ||
            input.From != Input.From || input.To != Input.To || input.Pages.Length != Input.Pages.Length ||
            input.Pages.Zip(Input.Pages).Any(pair => pair.First.Name != pair.Second.Name ||
                pair.First.Section != pair.Second.Section ||
                !pair.First.Widgets.SequenceEqual(pair.Second.Widgets)))
            throw new Rejection("duplicate_key");
    }
}

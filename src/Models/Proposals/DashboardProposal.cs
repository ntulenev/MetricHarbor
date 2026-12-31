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
/// <param name="Review">
/// Latest completed review.
/// </param>
/// <param name="DecidedBy">
/// Editor responsible for the decision.
/// </param>
/// <param name="Decided">
/// Decision time.
/// </param>
public sealed record DashboardProposal(ProposalId Id, IntegrationId Grant, string Subject,
    DateTime Submitted, ProposalDefinition Input, Dashboard Candidate,
    ImmutableArray<ProposalSource> Original, long Revision, string State,
    ProposalCheck? Review = null, UserId? DecidedBy = null, DateTime? Decided = null)
{
    /// <summary>
    /// Records a review without creating a draft.
    /// </summary>
    /// <param name="expected">
    /// Expected proposal revision.
    /// </param>
    /// <param name="editor">
    /// Current editor.
    /// </param>
    /// <param name="now">
    /// Current instant.
    /// </param>
    /// <param name="audience">
    /// Current project revision.
    /// </param>
    /// <param name="sources">
    /// Current approved metric and dataset snapshots.
    /// </param>
    /// <returns>
    /// The proposal with a new review revision.
    /// </returns>
    public DashboardProposal Reviewed(long expected, UserId editor, DateTime now, long audience,
        ImmutableArray<ProposalSource> sources)
    {
        RequirePending(expected);
        if (sources.Length != Original.Length || sources.Zip(Original).Any(pair =>
            pair.First.Metric != pair.Second.Metric || pair.First.Version != pair.Second.Version ||
            pair.First.Dataset != pair.Second.Dataset))
            throw new Rejection("unknown_metric");
        return this with
        {
            Revision = Revision + 1,
            Review = new(editor, now, audience, sources)
        };
    }

    /// <summary>
    /// Closes a proposal once and requires current evidence for adoption.
    /// </summary>
    /// <param name="expected">
    /// Expected proposal revision.
    /// </param>
    /// <param name="editor">
    /// Current editor.
    /// </param>
    /// <param name="now">
    /// Current instant.
    /// </param>
    /// <param name="audience">
    /// Current project revision.
    /// </param>
    /// <param name="sources">
    /// Current approved metric and dataset snapshots.
    /// </param>
    /// <param name="decision">
    /// Explicit decision and audience confirmation.
    /// </param>
    /// <returns>
    /// A terminal proposal with attribution.
    /// </returns>
    public DashboardProposal Decide(long expected, UserId editor, DateTime now, long audience,
        ImmutableArray<ProposalSource> sources, ProposalDecision decision)
    {
        RequirePending(expected);
        if (decision.Action == "adopt")
        {
            if (Review == null || Review.Reviewer != editor)
                throw new Rejection("forbidden");
            Models.Revision.Check(decision.AudienceRevision ?? throw new Rejection("missing_revision"),
                audience);
            if (Review.Audience != audience || !Review.Sources.SequenceEqual(sources))
                throw new Rejection("stale_revision");
        }
        else if (decision.Action != "reject")
            throw new Rejection("invalid_request");
        return this with
        {
            State = decision.Action == "adopt" ? "adopted" : "rejected",
            Revision = Revision + 1,
            DecidedBy = editor,
            Decided = now
        };
    }

    /// <summary>
    /// Projects a private inbox row without including any readings.
    /// </summary>
    /// <param name="publisher">
    /// Latest publisher.
    /// </param>
    /// <param name="publishedRevision">
    /// Latest published revision.
    /// </param>
    /// <returns>
    /// Status and identities visible to editors.
    /// </returns>
    public ProposalSummary Summarize(UserId? publisher = null, long? publishedRevision = null)
        => new(Id, Revision, Input.Name, Input.Pages.Length, Candidate.Widgets.Count(), State, Subject,
            Grant, Submitted, Review?.Reviewer, DecidedBy, Decided, State == "adopted" ? Candidate.Id : null,
            publisher, publishedRevision);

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
                !(pair.First.Blocks ?? []).SequenceEqual(pair.Second.Blocks ?? []) ||
                pair.First.Widgets.Length != pair.Second.Widgets.Length ||
                pair.First.Widgets.Zip(pair.Second.Widgets).Any(w =>
                    w.First with
                    {
                        Annotations = null
                    } != w.Second with
                    {
                        Annotations = null
                    } ||
                    !(w.First.Annotations ?? []).SequenceEqual(w.Second.Annotations ?? []))))
            throw new Rejection("duplicate_key");
    }

    private void RequirePending(long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (State != "pending")
            throw new Rejection("stale_revision");
    }
}

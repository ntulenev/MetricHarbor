namespace MetricHarbor.Models;

/// <summary>
/// Captures the requested human decision.
/// </summary>
/// <param name="Action">
/// Adopt or reject.
/// </param>
/// <param name="AudienceRevision">
/// Audience confirmed for a new draft.
/// </param>
public sealed record ProposalDecision(string Action, long? AudienceRevision);

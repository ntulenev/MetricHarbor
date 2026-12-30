namespace MetricHarbor.Models;

/// <summary>
/// Private inbox item with the latest publication attribution.
/// </summary>
/// <param name="Id">
/// Project request key.
/// </param>
/// <param name="Revision">
/// Proposal revision.
/// </param>
/// <param name="Name">
/// Proposed name.
/// </param>
/// <param name="Pages">
/// Number of proposed pages.
/// </param>
/// <param name="Widgets">
/// Number of proposed widgets.
/// </param>
/// <param name="State">
/// Decision status.
/// </param>
/// <param name="Subject">
/// Submitting service.
/// </param>
/// <param name="Grant">
/// Original grant.
/// </param>
/// <param name="Submitted">
/// Creation time.
/// </param>
/// <param name="Reviewer">
/// Most recent reviewer.
/// </param>
/// <param name="DecidedBy">
/// Editor who accepted or rejected the proposal.
/// </param>
/// <param name="Decided">
/// Decision time.
/// </param>
/// <param name="Dashboard">
/// New dashboard after adoption.
/// </param>
/// <param name="Publisher">
/// Latest publisher.
/// </param>
/// <param name="PublishedRevision">
/// Latest published dashboard revision.
/// </param>
public sealed record ProposalSummary(ProposalId Id, long Revision, string Name, int Pages, int Widgets,
    string State, string Subject, IntegrationId Grant, DateTime Submitted, UserId? Reviewer,
    UserId? DecidedBy, DateTime? Decided, DashboardId? Dashboard, UserId? Publisher,
    long? PublishedRevision);

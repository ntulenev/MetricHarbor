using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Live private preview of an unsaved design.
/// </summary>
/// <param name="Proposal">
/// Reviewed proposal.
/// </param>
/// <param name="AnonymousViewer">
/// Whether publication would include anonymous readers.
/// </param>
/// <param name="Metrics">
/// Verified pins.
/// </param>
/// <param name="Readings">
/// Live samples in widget order.
/// </param>
public sealed record ProposalPreview(DashboardProposal Proposal, bool AnonymousViewer,
    ImmutableArray<MetricDefinition> Metrics, ImmutableArray<Series> Readings);

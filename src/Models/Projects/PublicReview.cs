using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Records a sharing decision or the projected dashboards before approval.
/// </summary>
/// <param name="Revision">
/// Project revision used for concurrency checks.
/// </param>
/// <param name="PublicAddress">
/// Visitor address of the saved selection.
/// </param>
/// <param name="Publications">
/// Current approved publications or proposed replacements.
/// </param>
/// <param name="Preview">
/// Projected publications returned for preview only.
/// </param>
public sealed record PublicReview(long Revision, ProjectId? PublicAddress,
    ImmutableArray<PublicationApproval> Publications, ImmutableArray<Dashboard> Preview);

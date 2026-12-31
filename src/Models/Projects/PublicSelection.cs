using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Replaces the reviewed set of visitor publications.
/// </summary>
/// <param name="Publications">
/// Exact revisions to approve. An empty set withdraws every publication.
/// </param>
/// <param name="Rotate">
/// Retire the current visitor address when saving.
/// </param>
public sealed record PublicSelection(ImmutableArray<PublicationApproval> Publications, bool Rotate = false);

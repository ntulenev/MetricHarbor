using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// One ordered page of results from the same authorized snapshot as the count.
/// </summary>
/// <param name="Items">
/// Matching revisions.
/// </param>
/// <param name="Total">
/// Count before paging.
/// </param>
/// <param name="NextCursor">
/// Next offset when more entries exist.
/// </param>
public sealed record DecisionPage(ImmutableArray<ReportDecision> Items, int Total, int? NextCursor);

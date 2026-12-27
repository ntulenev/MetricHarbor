using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Calendar bounds and approved grouping choices.
/// </summary>
/// <param name="From">
/// First local day.
/// </param>
/// <param name="To">
/// Exclusive end.
/// </param>
/// <param name="Interval">
/// Time bucket.
/// </param>
/// <param name="GroupBy">
/// Dimension.
/// </param>
/// <param name="Filters">
/// Exact matches.
/// </param>
/// <param name="Empty">
/// Whether two constraints conflict.
/// </param>
/// <param name="PageFilters">
/// Linked selection before intersection with widget constraints.
/// </param>
/// <param name="LocalFilters">
/// Fixed restrictions on the widget.
/// </param>
public sealed record MetricQuery(
    DateOnly From, DateOnly To, string Interval, FieldKey? GroupBy,
    ImmutableDictionary<string, string> Filters, bool Empty = false,
    ImmutableDictionary<string, string>? PageFilters = null,
    ImmutableDictionary<string, string>? LocalFilters = null);

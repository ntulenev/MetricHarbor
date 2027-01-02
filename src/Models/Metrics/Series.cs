using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Shared result for browser, REST and tools.
/// </summary>
/// <param name="MetricKey">
/// Metric code.
/// </param>
/// <param name="Version">
/// Definition revision.
/// </param>
/// <param name="Unit">
/// Unit.
/// </param>
/// <param name="Precision">
/// Precision.
/// </param>
/// <param name="From">
/// Start.
/// </param>
/// <param name="To">
/// End.
/// </param>
/// <param name="TimeZone">
/// Dataset zone.
/// </param>
/// <param name="Interval">
/// Bucket width.
/// </param>
/// <param name="Filters">
/// Applied filters.
/// </param>
/// <param name="Points">
/// Aggregate values.
/// </param>
/// <param name="LastImportedAt">
/// Last arrival.
/// </param>
/// <param name="Stale">
/// Stale indicator.
/// </param>
/// <param name="Link">
/// Published view address.
/// </param>
/// <param name="EmptyIntersection">
/// Indicates that the requested and local filters are mutually exclusive.
/// </param>
/// <param name="PageFilters">
/// The page selection actually linked to this widget.
/// </param>
/// <param name="LocalFilters">
/// Independent fixed restrictions from the widget definition.
/// </param>
/// <param name="LastChangedAt">
/// Most recent dataset mutation, including manual corrections.
/// </param>
/// <param name="Generation">
/// Dataset change token for comparing series within a single page load.
/// </param>
/// <param name="SourceToken">
/// Opaque identity for correlating readings without exposing a private dataset identifier.
/// </param>
/// <param name="Goal">
/// Shared bound when enabled for this reading.
/// </param>
/// <param name="Previous">
/// Optional comparison with the preceding period.
/// </param>
/// <param name="AnyOf">
/// Alternative exact matches for a field. Each field must match at least one selection.
/// </param>
/// <param name="PageAnyOf">
/// Original page alternatives before intersecting local restrictions.
/// </param>
/// <param name="Sparkline">
/// Daily observations for a KPI trend, in the same snapshot as the main value.
/// </param>
public sealed record Series(
    MetricKey MetricKey, int Version, string Unit, int Precision, DateOnly From, DateOnly To,
    string TimeZone, string Interval, ImmutableDictionary<string, string> Filters,
    ImmutableArray<Point> Points, DateTime? LastImportedAt, bool Stale, string? Link,
    bool EmptyIntersection = false, ImmutableDictionary<string, string>? PageFilters = null,
    ImmutableDictionary<string, string>? LocalFilters = null, DateTime? LastChangedAt = null,
    string? Generation = null, string? SourceToken = null, MetricGoal? Goal = null,
    PeriodComparison? Previous = null,
    ImmutableDictionary<string, ImmutableArray<string>>? AnyOf = null,
    ImmutableDictionary<string, ImmutableArray<string>>? PageAnyOf = null,
    ImmutableArray<Point>? Sparkline = null)
{
    /// <summary>
    /// Verdict for a single total, absent when there is no numeric reading.
    /// </summary>
    public bool? GoalMet => Points is [{ Date: null, Group: null, MissingSummand: false } point]
        ? Goal?.Meets(point.Value) : null;

    /// <summary>
    /// Maximum combined readings in a single dashboard response.
    /// </summary>
    public const int PAGE_LIMIT = 100_000;
}

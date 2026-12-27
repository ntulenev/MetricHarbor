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
public sealed record Series(MetricKey MetricKey, int Version, string Unit, int Precision, DateOnly From, DateOnly To, string TimeZone, string Interval, ImmutableDictionary<string, string> Filters, ImmutableArray<Point> Points, DateTime? LastImportedAt, bool Stale, string? Link);

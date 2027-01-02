using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Contains the calendar and reporting dimensions available to a reader.
/// </summary>
/// <param name="TimeZone">
/// Reporting time zone.
/// </param>
/// <param name="Fields">
/// Exposed dimension fields.
/// </param>
internal sealed record ReaderSchema(string TimeZone, ImmutableArray<ReaderDimension> Fields);

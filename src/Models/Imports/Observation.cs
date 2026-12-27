using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Typed observation with immutable identity and payload.
/// </summary>
/// <param name="Id">
/// Stable row ID.
/// </param>
/// <param name="ObservedAt">
/// UTC observation time.
/// </param>
/// <param name="RowKey">
/// Canonical dimension tuple.
/// </param>
/// <param name="Values">
/// Supplied values.
/// </param>
/// <param name="Revision">
/// Optimistic revision.
/// </param>
public sealed record Observation(RowId Id, DateTime ObservedAt, string RowKey, ImmutableDictionary<string,
    FieldValue> Values, long Revision);

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Explicit destination metric revision and dimension identifiers.
/// </summary>
/// <param name="Id">
/// Selected destination metric.
/// </param>
/// <param name="Version">
/// Pinned destination revision.
/// </param>
/// <param name="Fields">
/// Destination fields in requirement order.
/// </param>
public sealed record MetricBinding(MetricId Id, int Version, ImmutableArray<FieldId> Fields);

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// The first set of simultaneous drafts that exceeds available slots.
/// </summary>
/// <param name="At">
/// UTC instant of the constrained run.
/// </param>
/// <param name="Available">
/// Free slots after expirations and earlier runs.
/// </param>
/// <param name="Views">
/// Team views competing for the available slots at this instant.
/// </param>
public sealed record RunConstraint(DateTime At, int Available, ImmutableArray<ViewId> Views);

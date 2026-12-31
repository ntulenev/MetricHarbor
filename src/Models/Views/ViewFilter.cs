using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Selected alternatives bound to a stable dataset field.
/// </summary>
/// <param name="Field">
/// Field referenced by at least one widget on the published page.
/// </param>
/// <param name="Values">
/// Exact canonical choices for this field.
/// </param>
public sealed record ViewFilter(FieldId Field, ImmutableArray<string> Values);

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Saved column mapping for a schema version.
/// </summary>
/// <param name="Target">
/// Destination dataset.
/// </param>
/// <param name="Schema">
/// Destination schema version.
/// </param>
/// <param name="Mapping">
/// Header names and text conversion settings.
/// </param>
public sealed record DeliverySettings(DatasetId Target, int Schema,
    ImmutableDictionary<string, string> Mapping) : WorkspaceInput;

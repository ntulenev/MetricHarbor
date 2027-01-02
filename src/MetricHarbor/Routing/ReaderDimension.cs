using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Describes one published reporting field without its ingestion settings.
/// </summary>
/// <param name="Id">
/// Stable field identity.
/// </param>
/// <param name="Key">
/// Filter key.
/// </param>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="Type">
/// Value type.
/// </param>
/// <param name="Allowed">
/// Published choices.
/// </param>
internal sealed record ReaderDimension(FieldId Id, FieldKey Key, string Name, string Type,
    ImmutableArray<string> Allowed);

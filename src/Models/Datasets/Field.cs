using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Stable schema column and constraints.
/// </summary>
/// <param name="Id">
/// Column identity.
/// </param>
/// <param name="Key">
/// Input code.
/// </param>
/// <param name="Name">
/// Display name.
/// </param>
/// <param name="Type">
/// Primitive type.
/// </param>
/// <param name="Required">
/// Required flag.
/// </param>
/// <param name="KeyPart">
/// Part of uniqueness.
/// </param>
/// <param name="Allowed">
/// Permitted text values.
/// </param>
/// <param name="Prepared">
/// Whether values are already aggregated.
/// </param>
public sealed record Field(FieldId Id, FieldKey Key, string Name, string Type, bool Required, bool KeyPart, ImmutableArray<string> Allowed, bool Prepared = false);

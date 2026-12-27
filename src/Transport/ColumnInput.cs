using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Column settings from the schema wizard.
/// </summary>
/// <param name="Key">
/// Column code.
/// </param>
/// <param name="Name">
/// Display name.
/// </param>
/// <param name="Type">
/// Primitive type.
/// </param>
/// <param name="Required">
/// Mandatory flag.
/// </param>
/// <param name="KeyPart">
/// Part of row key.
/// </param>
/// <param name="Allowed">
/// Permitted values.
/// </param>
/// <param name="Prepared">
/// Precomputed flag.
/// </param>
public sealed record ColumnInput(string Key, string Name, string Type, bool Required, bool KeyPart,
    string[]? Allowed = null, bool Prepared = false)
{
    /// <summary>
    /// Assigns an independent field identifier.
    /// </summary>
    /// <returns>
    /// New column definition.
    /// </returns>
    public Field Define() => new(new(Guid.NewGuid()), new(Key), Name, Type, Required, KeyPart, [.. Allowed ??
        []], Prepared);
}

using System.Globalization;

namespace MetricHarbor.Models;

/// <summary>
/// A primitive value with a canonical string representation for equality.
/// </summary>
/// <param name="Kind">
/// Data type.
/// </param>
/// <param name="Text">
/// Normalized value.
/// </param>
public sealed record FieldValue(string Kind, string Text)
{
    /// <summary>
    /// Encodes a number without insignificant trailing decimal places.
    /// </summary>
    /// <param name="value">
    /// Parsed number.
    /// </param>
    /// <returns>
    /// Canonical numeric field.
    /// </returns>
    public static FieldValue Number(decimal value) => new("number", value.ToString("G29", CultureInfo.InvariantCulture));

    /// <summary>
    /// Encodes type and length so embedded separators cannot alias adjacent key components.
    /// </summary>
    /// <returns>
    /// Unambiguous key component.
    /// </returns>
    public string Encode() => FormattableString.Invariant($"{Kind.Length}:{Kind}{Text.Length}:{Text}");
}

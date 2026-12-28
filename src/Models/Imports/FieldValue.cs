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
    public static FieldValue Number(decimal value) => new("number", value.ToString("G29",
        CultureInfo.InvariantCulture));

    /// <summary>
    /// Checks the original JSON digits before decimal conversion can round them.
    /// </summary>
    /// <param name="text">
    /// The numeric token.
    /// </param>
    /// <param name="value">
    /// Its exact decimal value on success.
    /// </param>
    /// <returns>
    /// Whether the measurement fits the portable PRECISION and SCALE.
    /// </returns>

    public static bool TryNumber(string text, out decimal value)
    {
        const int PRECISION = 15;
        const int SCALE = 12;
        value = default;
        var parts = text.Split('e', 'E');
        var exponent = 0;
        const int WITH_EXPONENT = 2;
        if (parts.Length > WITH_EXPONENT || parts.Length == WITH_EXPONENT &&
            !int.TryParse(parts[1], NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture,
                out exponent))
            return false;
        var dot = parts[0].IndexOf('.');
        var fraction = dot < 0 ? 0 : parts[0].Length - dot - 1;
        var digits = parts[0].Replace(".", "").TrimStart('-', '+', '0');
        var significant = digits.TrimEnd('0').Length;
        var integerPlaces = digits.Length - fraction + (long)exponent;
        return (significant == 0 || significant <= PRECISION && integerPlaces <= PRECISION &&
            significant - integerPlaces <= SCALE)
            && decimal.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out value);
    }

    /// <summary>
    /// Encodes type and length so embedded separators cannot alias adjacent key components.
    /// </summary>
    /// <returns>
    /// Unambiguous key component.
    /// </returns>
    public string Encode() => FormattableString.Invariant($"{Kind.Length}:{Kind}{Text.Length}:{Text}");
}

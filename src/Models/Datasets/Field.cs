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
public sealed record Field(FieldId Id, FieldKey Key, string Name, string Type, bool Required, bool KeyPart,
    ImmutableArray<string> Allowed, bool Prepared = false)
{
    /// <summary>
    /// Normalizes typed choices before publishing a schema and rejects ambiguous duplicates.
    /// </summary>
    /// <returns>
    /// A column whose choices use the stored observation representation.
    /// </returns>
    public Field Normalize()
    {
        if (Allowed.IsDefault || Allowed.Any(string.IsNullOrWhiteSpace))
            throw new Rejection("invalid_field");
        var choices = Allowed.Select(v => Canonical(v) ??
            throw new Rejection("invalid_field")).ToImmutableArray();
        if (choices.Distinct(StringComparer.Ordinal).Count() != choices.Length)
            throw new Rejection("invalid_field");
        return this with
        {
            Allowed = choices
        };
    }

    /// <summary>
    /// Compares the canonical input with choices from current or historical schemas.
    /// </summary>
    /// <param name="value">
    /// Validated observation text.
    /// </param>
    /// <returns>
    /// Whether this field permits the observation.
    /// </returns>
    public bool Allows(string value) => Allowed.IsEmpty || Allowed.Any(v => Canonical(v) == value);

    /// <summary>
    /// Interprets an exact filter value in the same representation as a stored observation.
    /// </summary>
    /// <param name="choice">
    /// Candidate scalar value.
    /// </param>
    /// <returns>
    /// Normalized text or null when the type cannot accept the value.
    /// </returns>
    internal string? Canonical(string choice) => Type switch
    {
        "text" when !choice.Contains('\0') => choice,
        "number" when FieldValue.TryNumber(choice, out var number) => FieldValue.Number(number).Text,
        "date" when DateOnly.TryParseExact(choice, "yyyy-MM-dd",
            System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.None, out _) => choice,
        "boolean" when bool.TryParse(choice, out var flag) => flag ? "true" : "false",
        _ => null
    };
}

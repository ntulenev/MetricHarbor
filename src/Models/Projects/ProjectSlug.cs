using System.Text.RegularExpressions;

namespace MetricHarbor.Models;

/// <summary>
/// Stable project code independent of its display label.
/// </summary>
public sealed record ProjectSlug
{
    /// <summary>
    /// Rejects an invalid project code.
    /// </summary>
    /// <param name="value">
    /// Candidate project code.
    /// </param>
    public ProjectSlug(string value)
    {
        if (value == null || !Regex.IsMatch(value, @"\A[a-z][a-z0-9_-]{0,63}\z",
            RegexOptions.CultureInvariant))
            throw new Rejection("invalid_code");
        Value = value;
    }
    /// <summary>
    /// Canonical value for persistence and transport.
    /// </summary>
    public string Value
    {
        get;
    }
    /// <inheritdoc/>
    public override string ToString() => Value;
}

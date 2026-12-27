using System.Text.RegularExpressions;

namespace MetricHarbor.Models;

/// <summary>
/// Stable dataset code independent of its display label.
/// </summary>
public sealed record DatasetKey
{
    /// <summary>
    /// Rejects an invalid dataset code.
    /// </summary>
    /// <param name="value">
    /// Candidate dataset code.
    /// </param>
    public DatasetKey(string value)
    {
        if (value == null || !Regex.IsMatch(value, @"\A[a-z][a-z0-9_]{0,63}\z",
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

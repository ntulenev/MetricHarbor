using System.Globalization;

namespace MetricHarbor.Models;

/// <summary>
/// Inclusive bound in the unit of one immutable metric revision.
/// </summary>
public sealed class MetricGoal
{
    /// <summary>
    /// Accepts a plain decimal without implicit rounding or floating point conversion.
    /// </summary>
    /// <param name="direction">
    /// Whether a reading must reach a minimum or stay within a maximum.
    /// </param>
    /// <param name="target">
    /// Exact decimal threshold in the metric unit.
    /// </param>
    public MetricGoal(string direction, string target)
    {
        const int MAX_DIGITS = 28;
        const NumberStyles FORMAT = NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint;
        if (direction is not (AT_LEAST or AT_MOST) || string.IsNullOrEmpty(target) ||
            target.Length > MAX_DIGITS + 2 || target.Count(char.IsAsciiDigit) > MAX_DIGITS ||
            target.Contains('\0') || !decimal.TryParse(target, FORMAT, CultureInfo.InvariantCulture,
                out _bound))
            throw new Rejection("invalid_goal");
        Direction = direction;
        Target = _bound.ToString(CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// Tests the unrounded reading. An absent observation has no verdict.
    /// </summary>
    /// <param name="reading">
    /// Aggregate before formatting.
    /// </param>
    /// <returns>
    /// Whether the inclusive bound was met, or null for a missing reading.
    /// </returns>
    public bool? Meets(decimal? reading) => reading == null ? null :
        Direction == AT_LEAST ? reading >= _bound : reading <= _bound;

    /// <summary>
    /// Direction of the inclusive comparison.
    /// </summary>
    public string Direction
    {
        get;
    }

    /// <summary>
    /// Exact threshold for storage and display.
    /// </summary>
    public string Target
    {
        get;
    }

    private const string AT_LEAST = "atLeast";
    private const string AT_MOST = "atMost";
    private readonly decimal _bound;
}

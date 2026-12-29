using System.Globalization;

namespace MetricHarbor.Models;

/// <summary>
/// Paired source totals for auditing one percentage without disclosing individual rows.
/// </summary>
/// <param name="Numerator">
/// Sum of present numerators with a present denominator.
/// </param>
/// <param name="Denominator">
/// Sum of denominators on the same rows.
/// </param>
/// <param name="Excluded">
/// Number of incomplete pairs excluded after filtering.
/// </param>
public sealed record RateInputs(string? Numerator, string? Denominator, long Excluded)
{
    /// <summary>
    /// Produces a percentage only when complete pairs have a nonzero denominator.
    /// </summary>
    /// <param name="date">
    /// Optional local period.
    /// </param>
    /// <param name="group">
    /// Optional dimension label.
    /// </param>
    /// <param name="numerator">
    /// Matched numerator sum.
    /// </param>
    /// <param name="denominator">
    /// Matched denominator sum.
    /// </param>
    /// <param name="excluded">
    /// Incomplete rows in this group.
    /// </param>
    /// <returns>
    /// One unrounded reading and its audit totals.
    /// </returns>
    public static Point Percentage(string? date, string? group, decimal? numerator, decimal? denominator,
        long excluded)
    {
        const decimal PERCENT = 100m;
        if (numerator.HasValue != denominator.HasValue || excluded < 0)
            throw new Rejection("incompatible_grain");
        var inputs = new RateInputs(numerator?.ToString(CultureInfo.InvariantCulture),
            denominator?.ToString(CultureInfo.InvariantCulture), excluded);
        try
        {
            return new(date, group, denominator is null or 0 ? null : numerator * PERCENT / denominator,
                inputs);
        }
        catch (OverflowException)
        {
            throw new Rejection("too_large");
        }
    }
}

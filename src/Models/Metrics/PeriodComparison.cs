using System.Globalization;

namespace MetricHarbor.Models;

/// <summary>
/// Exact comparison of two totals from one version, filter set and database snapshot.
/// </summary>
/// <param name="From">
/// First local day of the earlier reading.
/// </param>
/// <param name="To">
/// Exclusive local cutoff of the earlier reading.
/// </param>
/// <param name="ExactValue">
/// Earlier reading before display rounding.
/// </param>
/// <param name="Change">
/// Signed absolute difference in the original unit or percentage points.
/// </param>
/// <param name="RelativePercent">
/// Relative change against the magnitude of a nonzero prior value.
/// </param>
/// <param name="PercentagePoints">
/// Whether the change compares two percentages.
/// </param>
public sealed record PeriodComparison(DateOnly From, DateOnly To, string? ExactValue, string? Change,
    string? RelativePercent, bool PercentagePoints)
{
    /// <summary>
    /// Compares the exact aggregates and preserves missing values.
    /// </summary>
    /// <param name="current">
    /// Current ungrouped total.
    /// </param>
    /// <param name="prior">
    /// Immediately preceding ungrouped total.
    /// </param>
    /// <returns>
    /// Decimal text shared by dashboard, exports and service clients.
    /// </returns>
    public static PeriodComparison Between(Series current, Series prior)
    {
        const decimal PERCENT = 100m;
        var before = prior.Points.SingleOrDefault()?.Value;
        var after = current.Points.SingleOrDefault()?.Value;
        var diff = after - before;
        var percentage = current.Unit == "%";
        decimal? relative = null;
        if (!percentage && before is decimal baseline && baseline != 0 && diff is decimal delta)
        {
            try
            {
                relative = delta / Math.Abs(baseline) * PERCENT;
            }
            catch (OverflowException)
            {
                // Very small baselines can produce an unrepresentable relative percentage.
                relative = null;
            }
        }
        static string? Exact(decimal? value)
        {
            return value?.ToString(CultureInfo.InvariantCulture);
        }

        return new(prior.From, prior.To, Exact(before), Exact(diff), Exact(relative), percentage);
    }
}

namespace MetricHarbor.Models;

/// <summary>
/// One aggregate bucket.
/// </summary>
/// <param name="Date">
/// Local calendar label.
/// </param>
/// <param name="Group">
/// Optional group.
/// </param>
/// <param name="Value">
/// Unrounded result.
/// </param>
/// <param name="Rate">
/// Optional paired totals for a ratio of sums.
/// </param>
/// <param name="Previous">
/// Preceding total and change for a ranked group.
/// </param>
public sealed record Point(string? Date, string? Group, decimal? Value, RateInputs? Rate = null,
    PeriodComparison? Previous = null)
{
    /// <summary>
    /// Decimal text before conversion to a client floating point format.
    /// </summary>
    public string? ExactValue => Value?.ToString(System.Globalization.CultureInfo.InvariantCulture);
}

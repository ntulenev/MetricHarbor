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
/// <param name="Gap">
/// True only for a synthetic empty calendar bucket, never for a measured category with a null key.
/// </param>
public sealed record Point(string? Date, string? Group, decimal? Value, RateInputs? Rate = null,
    PeriodComparison? Previous = null, bool Gap = false)
{
    /// <summary>
    /// Whether a sum skipped at least one matched observation without a numeric value.
    /// </summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public bool MissingSummand
    {
        get; init;
    }

    /// <summary>
    /// Decimal text before conversion to a client floating point format.
    /// </summary>
    public string? ExactValue => Value?.ToString(System.Globalization.CultureInfo.InvariantCulture);
}

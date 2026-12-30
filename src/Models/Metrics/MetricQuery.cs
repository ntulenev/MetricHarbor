using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Calendar bounds and approved grouping choices.
/// </summary>
/// <param name="From">
/// First local day.
/// </param>
/// <param name="To">
/// Exclusive end.
/// </param>
/// <param name="Interval">
/// Time bucket.
/// </param>
/// <param name="GroupBy">
/// Dimension.
/// </param>
/// <param name="Filters">
/// Exact matches.
/// </param>
/// <param name="Empty">
/// Whether two constraints conflict.
/// </param>
/// <param name="PageFilters">
/// Linked selection before intersection with widget constraints.
/// </param>
/// <param name="LocalFilters">
/// Fixed restrictions on the widget.
/// </param>
/// <param name="AnyOf">
/// Alternative exact matches for a field. Each field must match at least one selection.
/// </param>
/// <param name="PageAnyOf">
/// Original page alternatives before intersecting local restrictions.
/// </param>
/// <param name="Weekdays">
/// Included ISO weekdays.
/// </param>
/// <param name="Holidays">
/// Dates excluded in the reporting time zone.
/// </param>
public sealed record MetricQuery(
    DateOnly From, DateOnly To, string Interval, FieldKey? GroupBy,
    ImmutableDictionary<string, string> Filters, bool Empty = false,
    ImmutableDictionary<string, string>? PageFilters = null,
    ImmutableDictionary<string, string>? LocalFilters = null,
    ImmutableDictionary<string, ImmutableArray<string>>? AnyOf = null,
    ImmutableDictionary<string, ImmutableArray<string>>? PageAnyOf = null,
    ImmutableArray<int>? Weekdays = null, ImmutableArray<DateOnly>? Holidays = null)
{
    /// <summary>
    /// Moves a total back by whole calendar months or the same count of local days.
    /// The dataset zone is applied to both intervals by the same storage query.
    /// </summary>
    /// <returns>
    /// Earlier half-open range, preserving all authorized filters.
    /// </returns>
    public MetricQuery Previous()
    {
        const int MONTHS_PER_YEAR = 12;
        if (Interval != "total" || From >= To)
            throw new Rejection("invalid_period");
        var months = (To.Year - From.Year) * MONTHS_PER_YEAR + To.Month - From.Month;
        try
        {
            var start = From.Day == 1 && To.Day == 1
                ? From.AddMonths(-months) : From.AddDays(From.DayNumber - To.DayNumber);
            return this with
            {
                From = start,
                To = From
            };
        }
        catch (ArgumentOutOfRangeException)
        {
            throw new Rejection("invalid_period");
        }
    }
}

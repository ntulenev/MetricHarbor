using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// A reusable page selection with inclusive start and exclusive end dates.
/// </summary>
/// <param name="From">
/// First selected date.
/// </param>
/// <param name="To">
/// First date outside the selection.
/// </param>
/// <param name="Period">
/// Fixed dates or the previous complete calendar month or quarter.
/// </param>
/// <param name="Filters">
/// Restrictions to apply to widgets linked to their stable field identifiers.
/// </param>
public sealed record ViewSelection(DateOnly From, DateOnly To, string Period,
    ImmutableArray<ViewFilter> Filters)
{
    /// <summary>
    /// Resolves relative periods using the supplied calendar date.
    /// </summary>
    /// <param name="today">
    /// Current day in the reporting calendar.
    /// </param>
    /// <returns>
    /// The selection with concrete date boundaries.
    /// </returns>
    public ViewSelection Resolve(DateOnly today)
    {
        if (Period == "fixed")
            return this;
        var months = Period switch
        {
            "previousMonth" => 1,
            "previousQuarter" => QUARTER_MONTHS,
            _ => throw new Rejection("invalid_period")
        };
        var firstMonth = today.Month - (today.Month - 1) % months;
        var end = new DateOnly(today.Year, firstMonth, 1);
        if (end.Year == 1 && end.Month <= months)
            throw new Rejection("invalid_period");
        return this with
        {
            From = end.AddMonths(-months),
            To = end
        };
    }

    /// <summary>
    /// Checks range and selection limits before consulting the dashboard.
    /// </summary>
    internal void Validate()
    {
        if (Period is not ("fixed" or "previousMonth" or "previousQuarter") ||
            To <= From || To.DayNumber - From.DayNumber > MAX_DAYS)
            throw new Rejection("invalid_period");
        if (Filters.IsDefault || Filters.Length > MAX_FIELDS)
            throw new Rejection("invalid_dimension");
        var seen = new HashSet<FieldId>();
        foreach (var filter in Filters)
        {
            if (filter?.Field == null || !seen.Add(filter.Field) || filter.Values.IsDefaultOrEmpty ||
                filter.Values.Length > MetricDefinition.MAX_SELECTIONS ||
                filter.Values.Any(v => string.IsNullOrWhiteSpace(v) || v.Length > MAX_VALUE ||
                    v.Any(char.IsControl)) || filter.Values.Distinct().Count() != filter.Values.Length)
                throw new Rejection("invalid_dimension");
        }
    }

    private const int QUARTER_MONTHS = 3;
    private const int MAX_DAYS = 731;
    private const int MAX_FIELDS = 32;
    private const int MAX_VALUE = 256;
}

using System.Globalization;

namespace MetricHarbor.Models;

/// <summary>
/// Keeps one published aggregate and its position without storing the source dashboard.
/// </summary>
/// <param name="Widget">
/// Identity of the widget or secondary axis.
/// </param>
/// <param name="Title">
/// Display label at capture time.
/// </param>
/// <param name="Metric">
/// Pinned metric identity.
/// </param>
/// <param name="Layout">
/// Published grid position.
/// </param>
/// <param name="Data">
/// Resolved results with exact decimals and effective restrictions.
/// </param>
/// <param name="Grouped">
/// True for grouped readings, false for totals and null for legacy captures with unknown grouping.
/// </param>
/// <param name="Calculation">
/// Configured transform and calendar, absent for an unrecoverable legacy calculation.
/// </param>
/// <param name="Presentation">
/// Frozen chart and section settings, absent for earlier editions that stored only values.
/// </param>
public sealed record ReportReading(WidgetId Widget, string Title, MetricId Metric, Layout Layout,
    Series Data, bool? Grouped = null, ReportCalculation? Calculation = null,
    ReportPresentation? Presentation = null)
{
    /// <summary>
    /// Adds explicit null rows for wholly absent buckets, preserving all observed groups.
    /// </summary>
    /// <param name="binding">
    /// Effective widget query, including calendar exclusions.
    /// </param>
    /// <returns>
    /// A complete calendar that separates missing observations from a measured zero.
    /// </returns>
    public ReportReading WithGaps(MetricQuery binding)
    {
        if (Data.Interval == "total")
            return this;
        if (Data.To.DayNumber - Data.From.DayNumber > Series.PAGE_LIMIT)
            throw new Rejection("too_many_points");
        var observed = Data.Points.Select(point => point.Date).ToHashSet(StringComparer.Ordinal);
        var dates = new HashSet<int>();
        var missing = new List<Point>();
        var holidays = binding.Holidays?.ToHashSet();
        for (var day = Data.From; day < Data.To; day = day.AddDays(1))
        {
            var weekday = ((int)day.DayOfWeek + DAYS_BEFORE_SUNDAY) % DAYS_IN_WEEK;
            if (binding.Weekdays is { } selected && !selected.Contains(weekday + 1) ||
                holidays?.Contains(day) == true)
                continue;
            var bucket = Data.Interval switch
            {
                "month" => day.DayNumber - day.Day + 1,
                "week" => day.DayNumber - weekday,
                _ => day.DayNumber
            };
            if (dates.Add(bucket))
            {
                var key = DateOnly.FromDayNumber(bucket).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                if (!observed.Contains(key))
                    missing.Add(new(key, null, null, Gap: true));
            }
        }
        if (missing.Count == 0)
            return this;
        var points = Data.Points.Concat(missing).OrderBy(point => point.Date, StringComparer.Ordinal);
        return this with
        {
            Data = Data with
            {
                Points = [.. points]
            }
        };
    }

    /// <summary>
    /// Detects partial sums, stale readings, empty ranges and calendar gaps.
    /// </summary>
    /// <returns>
    /// Whether approval requires an explanation.
    /// </returns>
    public bool RequiresReview() => Data.Stale || Data.Points.IsDefaultOrEmpty ||
        Data.Previous?.MissingSummand == true || Data.Sparkline?.Any(p => p.MissingSummand) == true ||
        Data.Points.Any(point => point.Value == null || point.MissingSummand ||
            point.Previous?.MissingSummand == true);

    private const int DAYS_IN_WEEK = 7;
    private const int DAYS_BEFORE_SUNDAY = DAYS_IN_WEEK - 1;
}

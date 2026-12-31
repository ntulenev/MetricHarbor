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
public sealed record ReportReading(WidgetId Widget, string Title, MetricId Metric, Layout Layout, Series Data)
{
    /// <summary>
    /// Detects missing results and unobserved calendar buckets in the displayed series.
    /// </summary>
    /// <param name="binding">
    /// Effective widget query, including calendar exclusions.
    /// </param>
    /// <returns>
    /// Whether approval requires an explanation.
    /// </returns>
    public bool RequiresReview(MetricQuery binding)
    {
        if (Data.Stale || Data.Points.IsDefaultOrEmpty || Data.Points.Any(point => point.Value == null))
            return true;
        if (Data.Interval == "total")
            return false;
        var observed = Data.Points.Select(point => point.Date).Distinct().Count();
        var dates = new HashSet<int>();
        for (var day = Data.From; day < Data.To; day = day.AddDays(1))
        {
            var weekday = ((int)day.DayOfWeek + DAYS_BEFORE_SUNDAY) % DAYS_IN_WEEK;
            if (binding.Weekdays is { } selected && !selected.Contains(weekday + 1) ||
                binding.Holidays?.Contains(day) == true)
                continue;
            var bucket = Data.Interval switch
            {
                "month" => day.DayNumber - day.Day + 1,
                "week" => day.DayNumber - weekday,
                _ => day.DayNumber
            };
            dates.Add(bucket);
        }
        return observed < dates.Count;
    }

    private const int DAYS_IN_WEEK = 7;
    private const int DAYS_BEFORE_SUNDAY = DAYS_IN_WEEK - 1;
}

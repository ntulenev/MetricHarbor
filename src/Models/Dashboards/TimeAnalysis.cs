using System.Collections.Immutable;
using System.Globalization;

namespace MetricHarbor.Models;

/// <summary>
/// Calendar selection, reference dates and transformations for a versioned reading.
/// </summary>
/// <param name="Mode">
/// Optional moving window, cumulative sum or shifted comparison.
/// </param>
/// <param name="Sparkline">
/// Request daily observations alongside the KPI.
/// </param>
/// <param name="Weekdays">
/// Included ISO weekdays, Monday through Sunday. Null includes all days.
/// </param>
/// <param name="Holidays">
/// Excluded dates in the metric time zone.
/// </param>
public sealed record TimeAnalysis(string? Mode = null, bool Sparkline = false,
    ImmutableArray<int>? Weekdays = null, ImmutableArray<DateOnly>? Holidays = null)
{
    /// <summary>
    /// Whether an extra period must be read.
    /// </summary>
    /// <returns>
    /// True for a calendar offset.
    /// </returns>
    public bool IsShifted() => Mode is "previousWeek" or "previousMonth" or "previousYear";

    /// <summary>
    /// Rejects incompatible grains and calculations before saving or publishing a widget.
    /// </summary>
    /// <param name="widget">
    /// Widget owning the analysis.
    /// </param>
    /// <param name="metric">
    /// Pinned metric version.
    /// </param>
    public void Validate(Widget widget, MetricDefinition metric)
    {
        if (Weekdays is { } days && (days.IsDefaultOrEmpty || days.Any(day => day is < 1 or > 7) ||
                days.Distinct().Count() != days.Length) ||
            Holidays is { } dates && (dates.IsDefault || dates.Length > HOLIDAY_LIMIT ||
                dates.Distinct().Count() != dates.Length))
            throw new Rejection("invalid_period");
        if ((IsShifted() || Sparkline) && widget.Type != "kpi" || IsShifted() && widget.ComparePrevious ||
            (Weekdays != null || Holidays != null || Sparkline) && widget.WholeMonths ||
            (Weekdays != null || Holidays != null) &&
            (widget.Record != null || widget.Detail != null || widget.RightAxis != null))
            throw new Rejection("invalid_widget");
        if (Mode == null || IsShifted())
            return;
        if (widget.Type is not ("line" or "bar" or "table") ||
            widget.Interval is not ("day" or "week" or "month") || widget.Detail != null ||
            widget.Record != null || widget.ShowGoal || widget.Ranking != null)
            throw new Rejection("invalid_widget");
        if (!metric.IsAdditive() || Mode != "cumulative" && (Window == 0 || widget.Interval != "day"))
            throw new Rejection("incompatible_aggregation");
    }

    /// <summary>
    /// Shifts complete months as a unit and partial ranges by their first and last included dates.
    /// </summary>
    /// <param name="query">
    /// Active period and authorized filters.
    /// </param>
    /// <returns>
    /// Reference query in the same reporting calendar.
    /// </returns>
    public MetricQuery Reference(MetricQuery query)
    {
        DateOnly Shift(DateOnly date)
        {
            return Mode switch
            {
                "previousWeek" => date.AddDays(-DAYS_PER_WEEK),
                "previousMonth" => date.AddMonths(-1),
                "previousYear" => date.AddYears(-1),
                _ => throw new Rejection("invalid_period")
            };
        }

        try
        {
            if (query.To <= query.From)
                throw new Rejection("invalid_period");
            var wholeMonths = query.From.Day == 1 && query.To.Day == 1;
            var end = wholeMonths ? Shift(query.To) : Shift(query.To.AddDays(-1)).AddDays(1);
            return query with
            {
                From = Shift(query.From),
                To = end
            };
        }
        catch (ArgumentOutOfRangeException)
        {
            throw new Rejection("invalid_period");
        }
    }

    /// <summary>
    /// Applies a trailing calculation independently to each category in calendar order.
    /// </summary>
    /// <param name="series">
    /// Filtered and ordered source readings.
    /// </param>
    /// <returns>
    /// New points with the same dates and gaps, leaving cached input immutable.
    /// </returns>
    public Series Transform(Series series)
    {
        if (Mode == null || IsShifted())
            return series;
        var points = series.Points.ToBuilder();
        var groups = series.Points.Select((point, index) => (point, index)).GroupBy(x => x.point.Group);
        try
        {
            foreach (var group in groups)
            {
                var history = new Queue<(int Day, decimal Value)>();
                var sum = 0m;
                int? latestPartialDay = null;
                foreach (var (point, index) in group)
                {
                    var day = Window == 0 ? 0 : DateOnly.ParseExact(point.Date!, "yyyy-MM-dd",
                        CultureInfo.InvariantCulture).DayNumber;
                    if (point.MissingSummand)
                        latestPartialDay = day;
                    if (point.Value is not { } value)
                        continue;
                    if (Window > 0)
                    {
                        while (history.TryPeek(out var oldest) && oldest.Day <= day - Window)
                            sum -= history.Dequeue().Value;
                        history.Enqueue((day, value));
                    }
                    sum += value;
                    points[index] = point with
                    {
                        Value = Window == 0 ? sum : sum / history.Count,
                        MissingSummand = latestPartialDay is { } last && (Window == 0 || last > day - Window)
                    };
                }
            }
        }
        catch (OverflowException)
        {
            throw new Rejection("too_large");
        }
        return series with
        {
            Points = points.ToImmutable()
        };
    }

    private int Window => Mode switch
    {
        "rolling7" => DAYS_PER_WEEK,
        "rolling30" => 30,
        "rolling90" => 90,
        _ => 0
    };

    private const int DAYS_PER_WEEK = 7;
    private const int HOLIDAY_LIMIT = 366;
}

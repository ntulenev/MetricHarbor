using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Calendar and completeness requirements for one dataset.
/// </summary>
/// <param name="Period">
/// Daily, Monday through Sunday, calendar month, or off.
/// </param>
/// <param name="GraceHours">
/// Elapsed hours after the end of each period.
/// </param>
/// <param name="GroupField">
/// Text field for exact coverage checks.
/// </param>
/// <param name="Groups">
/// Distinct required group values.
/// </param>
/// <param name="MinimumRows">
/// Minimum expected observations per period.
/// </param>
public sealed record DeliveryRule(string Period, int GraceHours, FieldKey? GroupField,
    ImmutableArray<string> Groups, int MinimumRows)
{
    /// <summary>
    /// Extra weekdays after the local period boundary, before clock hours.
    /// </summary>
    public int GraceBusinessDays { get; init; }

    /// <summary>
    /// Checks the rule against an active schema.
    /// </summary>
    /// <param name="schema">
    /// Target dataset.
    /// </param>
    public void Validate(Dataset schema)
    {
        if (schema.Archived)
            throw new Rejection("archived");
        if (Period is not ("daily" or "weekly" or "monthly" or "off") ||
            GraceHours is < 0 or > MAX_GRACE || GraceBusinessDays is < 0 or > MAX_WEEKDAYS ||
            MinimumRows is < 1 or > MAX_ROWS || Groups.IsDefault || Groups.Length > MAX_GROUPS ||
            Groups.IsEmpty != (GroupField == null) ||
            Groups.Any(x => string.IsNullOrWhiteSpace(x) || x.Length > MAX_LENGTH || x.Contains('\0')) ||
            Groups.Distinct(StringComparer.Ordinal).Count() != Groups.Length)
            throw new Rejection("invalid_request");
        if (GroupField != null)
        {
            var field = schema.Fields.SingleOrDefault(f => f.Key == GroupField);
            if (field == null || field.Type != "text" || Groups.Any(value => !field.Allows(value)))
                throw new Rejection("invalid_dimension");
        }
    }

    /// <summary>
    /// Finds the latest completed period whose grace time has elapsed.
    /// </summary>
    /// <param name="now">
    /// Current UTC instant.
    /// </param>
    /// <param name="zone">
    /// Dataset time zone.
    /// </param>
    /// <returns>
    /// The latest due window or no window for a disabled rule.
    /// </returns>
    public ReportingWindow? Latest(DateTime now, TimeZoneInfo zone)
    {
        if (Period == "off")
            return null;
        var local = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now.AddHours(-GraceHours), zone));
        if (Period == "weekly")
            local = local.AddDays(-(((int)local.DayOfWeek + DAYS_PER_WEEK - (int)DayOfWeek.Monday)
                % DAYS_PER_WEEK));
        if (Period == "monthly")
            local = new(local.Year, local.Month, 1);
        var due = Window(Shift(local, -1), zone);
        while (due.Due > now)
            due = Window(Shift(due.Start, -1), zone);
        return due;
    }

    /// <summary>
    /// Builds consecutive local boundaries even when the UTC offset changes.
    /// </summary>
    /// <param name="start">
    /// First local date.
    /// </param>
    /// <param name="zone">
    /// Dataset time zone.
    /// </param>
    /// <returns>
    /// Calendar period and deadline.
    /// </returns>
    public ReportingWindow Window(DateOnly start, TimeZoneInfo zone)
    {
        DateTime Boundary(DateOnly day)
        {
            var time = day.ToDateTime(TimeOnly.MinValue);
            while (zone.IsInvalidTime(time))
                time = time.AddMinutes(1);
            return zone.IsAmbiguousTime(time)
                ? new DateTimeOffset(time, zone.GetAmbiguousTimeOffsets(time).Max()).UtcDateTime
                : TimeZoneInfo.ConvertTimeToUtc(time, zone);
        }

        var end = Shift(start, 1);
        var deadline = end;
        for (var remaining = GraceBusinessDays; remaining > 0; remaining--)
        {
            do
            {
                deadline = deadline.AddDays(1);
            }
            while (deadline.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday);
        }
        return new(start, Boundary(start), Boundary(end), Boundary(deadline).AddHours(GraceHours));
    }

    /// <summary>
    /// Distinguishes late or misplaced deliveries from partial coverage.
    /// </summary>
    /// <param name="window">
    /// Period under review.
    /// </param>
    /// <param name="coverage">
    /// Observed rows and receipt.
    /// </param>
    /// <param name="now">
    /// Current UTC instant.
    /// </param>
    /// <returns>
    /// A single finding with all missing groups.
    /// </returns>
    public DeliveryAssessment Assess(ReportingWindow window, WindowCoverage coverage, DateTime now)
    {
        var missing = Groups.Except(coverage.Present, StringComparer.Ordinal).ToImmutableArray();
        var status = now < window.Due ? "pending" :
            coverage.Rows == 0 ? coverage.Delivered >= window.From && coverage.LastObservation < window.From
                ? "old_observations" : "missing_delivery" :
            !missing.IsEmpty ? "missing_groups" : coverage.Rows < MinimumRows ? "incomplete" : "complete";
        return new(window, status, coverage.Rows, missing, coverage.Batch);
    }

    /// <summary>
    /// Advances by one local calendar period.
    /// </summary>
    /// <param name="previous">
    /// Previously checked window.
    /// </param>
    /// <param name="zone">
    /// Dataset time zone.
    /// </param>
    /// <returns>
    /// The next period with the applicable daylight saving offset.
    /// </returns>
    public ReportingWindow Next(ReportingWindow previous, TimeZoneInfo zone) =>
        Window(Shift(previous.Start, 1), zone);

    /// <summary>
    /// Checks covered calendar periods against the monitor watermark and unresolved changes.
    /// </summary>
    /// <param name="range">
    /// Portfolio interval in dataset dates.
    /// </param>
    /// <param name="latest">
    /// Most recent assessment for this rule revision.
    /// </param>
    /// <param name="unverified">
    /// Open issues and periods queued for rechecking.
    /// </param>
    /// <param name="now">
    /// Snapshot time in UTC.
    /// </param>
    /// <param name="zone">
    /// Dataset calendar.
    /// </param>
    /// <returns>
    /// Whether all applicable due periods can contribute to a combined reading.
    /// </returns>
    public bool Verified(PortfolioRequest range, DeliveryAssessment? latest,
        IReadOnlyList<DateOnly> unverified, DateTime now, TimeZoneInfo zone)
    {
        if (Latest(now, zone) is not { } due)
            return true;
        bool Intersects(DateOnly start) => start < range.To && Shift(start, 1) > range.From;
        if (Shift(due.Start, 1) <= range.From)
            return true;
        if (latest == null)
            return false;
        var checkedThrough = latest.Window.Start;
        if (checkedThrough < due.Start && Shift(checkedThrough, 1) < range.To)
            return false;
        if (Intersects(checkedThrough) && latest.Status != "complete")
            return false;
        return !unverified.Any(start => start <= due.Start && Intersects(start));
    }

    private DateOnly Shift(DateOnly date, int count) => Period == "monthly"
        ? date.AddMonths(count)
        : date.AddDays(Period == "weekly" ? count * DAYS_PER_WEEK : count);

    private const int MAX_WEEKDAYS = 20;

    private const int DAYS_PER_WEEK = 7;
    private const int MAX_GRACE = 168;
    private const int MAX_GROUPS = 100;
    private const int MAX_LENGTH = 160;
    private const int MAX_ROWS = 1_000_000;
}

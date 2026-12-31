namespace MetricHarbor.Models;

/// <summary>
/// Bounds retained reports and forecasts competition between recurring and existing editions.
/// </summary>
/// <param name="Used">
/// Unexpired editions, including withdrawals and corrections.
/// </param>
/// <param name="Annual">
/// Conservative calendar demand for the enabled schedules in a retention window.
/// </param>
/// <param name="FirstExpiry">
/// UTC time of the earliest slot release, if any.
/// </param>
public sealed record ReportCapacity(int Used, int Annual, DateTime? FirstExpiry = null)
{
    /// <summary>
    /// Checks the project limit after expired editions have been excluded.
    /// </summary>
    /// <param name="retained">
    /// Current unexpired editions.
    /// </param>
    public static void RequireSlot(int retained)
    {
        if (retained >= PROJECT_LIMIT)
            throw new Rejection("report_capacity");
    }

    /// <summary>
    /// Aggregates demand without including disabled schedules.
    /// </summary>
    /// <param name="used">
    /// Occupied slots.
    /// </param>
    /// <param name="schedules">
    /// Project schedule inventory.
    /// </param>
    /// <returns>
    /// Active demand and current usage.
    /// </returns>
    public static ReportCapacity Measure(int used, IEnumerable<ReviewSchedule> schedules) =>
        new(used, schedules.Where(s => s.Cadence.Enabled).Sum(s => s.Cadence.Frequency switch
        {
            "weekly" => WEEKLY_MAXIMUM,
            "monthly" => MONTHLY_MAXIMUM,
            _ => throw new Rejection("invalid_period")
        }));

    /// <summary>
    /// Rejects a schedule if any projected run would exceed retained capacity within a year.
    /// </summary>
    /// <param name="now">
    /// UTC scheduling time.
    /// </param>
    /// <param name="expires">
    /// Actual expiration times of current editions.
    /// </param>
    /// <param name="schedules">
    /// All schedules including the proposed change.
    /// </param>
    public static void RequireSchedule(DateTime now, DateTime[] expires, ReviewSchedule[] schedules)
    {
        if (Measure(expires.Length, schedules).Annual > PROJECT_LIMIT)
            throw new Rejection("report_capacity");
        var runs = new List<DateTime>();
        var horizon = now.AddDays(RETENTION_DAYS);
        foreach (var item in schedules.Where(s => s.Cadence.Enabled))
        {
            var zone = TimeZoneInfo.FindSystemTimeZoneById(item.Zone);
            var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now, zone));
            var latest = item.Cadence.Boundary(today);
            var end = latest > item.Next ? latest : item.Next;
            while (true)
            {
                var midnight = end.ToDateTime(TimeOnly.MinValue);
                while (zone.IsInvalidTime(midnight))
                    midnight = midnight.AddMinutes(1);
                var due = zone.IsAmbiguousTime(midnight)
                    ? new DateTimeOffset(midnight, zone.GetAmbiguousTimeOffsets(midnight).Max()).UtcDateTime
                    : TimeZoneInfo.ConvertTimeToUtc(midnight, zone);
                if (due >= horizon)
                    break;
                runs.Add(due < now ? now : due);
                end = item.Cadence.Shift(end, true);
            }
        }
        var pending = 0;
        foreach (var due in runs.Order())
        {
            RequireSlot(expires.Count(expiry => expiry > due) + pending);
            pending++;
        }
    }

    /// <summary>
    /// Maximum unexpired editions in a project.
    /// </summary>
    public int Limit => PROJECT_LIMIT;

    /// <summary>
    /// Upper bound for weekly cutoffs during retention.
    /// </summary>
    public int Weekly => WEEKLY_MAXIMUM;

    /// <summary>
    /// Upper bound for monthly cutoffs during retention.
    /// </summary>
    public int Monthly => MONTHLY_MAXIMUM;

    /// <summary>
    /// Lifetime of each edition after capture.
    /// </summary>
    public int RetentionDays => RETENTION_DAYS;

    /// <summary>
    /// UTC retention window shared by capture and planning.
    /// </summary>
    public const int RETENTION_DAYS = 365;
    private const int PROJECT_LIMIT = 200;
    private const int WEEKLY_MAXIMUM = 53;
    private const int MONTHLY_MAXIMUM = 13;
}

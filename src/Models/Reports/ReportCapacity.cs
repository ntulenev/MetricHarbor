using System.Collections.Immutable;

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
/// <param name="Plan">
/// Detailed forecast when the complete inventory is available.
/// </param>
public sealed record ReportCapacity(int Used, int Annual, DateTime? FirstExpiry = null,
    CapacityPlan? Plan = null)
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
    /// Projects eligible runs and simulates each pause independently using the admission calendar.
    /// </summary>
    /// <param name="now">
    /// UTC planning instant.
    /// </param>
    /// <param name="slots">
    /// Retained slots in this project, including editions no longer listed on a page.
    /// </param>
    /// <param name="schedules">
    /// Eligible schedules of this project.
    /// </param>
    /// <returns>
    /// Current occupancy and the first competing run in the next retention window.
    /// </returns>
    public static ReportCapacity Forecast(DateTime now, ReportSlot[] slots, ReviewSchedule[] schedules)
    {
        var retained = slots.Where(slot => slot.Expires > now).ToArray();
        var expires = retained.Select(slot => slot.Expires).ToArray();
        var runs = Calendar(now, schedules);
        var pauses = runs.GroupBy(r => r.View).Select(group =>
            new PauseImpact(group.Key, group.Count(), FirstConflict(expires, runs, group.Key)))
            .ToImmutableArray();
        return Measure(retained.Length, schedules) with
        {
            FirstExpiry = expires.Length > 0 ? expires.Min() : null,
            Plan = new(retained.Count(s => s.Status == "draft"), retained.Count(s => s.Status == "published"),
                retained.Count(s => s.Status == "withdrawn"), retained.Count(s => s.Correction),
                runs.Length, FirstConflict(expires, runs), pauses)
        };
    }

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
        if (Measure(expires.Length, schedules).Annual > PROJECT_LIMIT ||
            FirstConflict(expires, Calendar(now, schedules)) != null)
            throw new Rejection("report_capacity");
    }

    private static (ViewId View, DateTime Due)[] Calendar(DateTime now, ReviewSchedule[] schedules)
    {
        var runs = new List<(ViewId View, DateTime Due)>();
        var horizon = now.AddDays(RETENTION_DAYS);
        foreach (var item in schedules.Where(s => s.Cadence.Enabled))
        {
            var zone = TimeZoneInfo.FindSystemTimeZoneById(item.Zone);
            var first = item.DispatchAt is { } dispatch && dispatch > now ? dispatch : now;
            if (first >= horizon)
                continue;
            var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(first, zone));
            var latest = item.Cadence.Boundary(today);
            var end = latest > item.Next ? latest : item.Next;
            while (true)
            {
                var due = ReviewCadence.Midnight(end, zone);
                if (due >= horizon)
                    break;
                runs.Add((item.View, due < first ? first : due));
                end = item.Cadence.Shift(end, true);
            }
        }
        return runs.OrderBy(r => r.Due).ThenBy(r => r.View.Value).ToArray();
    }

    private static RunConstraint? FirstConflict(DateTime[] expires, (ViewId View, DateTime Due)[] runs,
        ViewId? paused = null)
    {
        var pending = 0;
        foreach (var group in runs.Where(r => r.View != paused).GroupBy(r => r.Due))
        {
            var available = PROJECT_LIMIT - expires.Count(expiry => expiry > group.Key) - pending;
            if (group.Count() > available)
                return new(group.Key, Math.Max(0, available), group.Select(r => r.View).ToImmutableArray());
            pending += group.Count();
        }
        return null;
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
    // A catch-up on Sunday can precede 53 Monday cutoffs in the same window.
    private const int WEEKLY_MAXIMUM = 54;
    private const int MONTHLY_MAXIMUM = 13;
}

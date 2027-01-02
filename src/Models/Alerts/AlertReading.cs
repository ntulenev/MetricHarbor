namespace MetricHarbor.Models;

/// <summary>
/// Evidence for the most recent evaluated day.
/// </summary>
/// <param name="Day">
/// Closed day in the dataset zone.
/// </param>
/// <param name="Value">
/// Observed daily result.
/// </param>
/// <param name="Reference">
/// Comparison baseline if available.
/// </param>
/// <param name="Violation">
/// Violation, pass or unknown.
/// </param>
/// <param name="Streak">
/// Length of the trailing streak.
/// </param>
public sealed record AlertReading(DateOnly Day, decimal? Value, decimal? Reference,
    bool? Violation, int Streak)
{
    /// <summary>
    /// Measures consecutive calendar days with a complete prior window.
    /// </summary>
    /// <param name="rule">
    /// Validated rule.
    /// </param>
    /// <param name="goal">
    /// Pinned metric goal.
    /// </param>
    /// <param name="day">
    /// Last completed day.
    /// </param>
    /// <param name="values">
    /// Daily readings keyed by calendar day.
    /// </param>
    /// <param name="partial">
    /// Known incomplete sums. They count as neither a pass nor a breach, even for a missing-data rule.
    /// </param>
    /// <returns>
    /// Current observation and bounded streak.
    /// </returns>
    public static AlertReading Evaluate(AlertRule rule, MetricGoal? goal, DateOnly day,
        IReadOnlyDictionary<DateOnly, decimal?> values, IReadOnlySet<DateOnly>? partial = null)
    {
        decimal? Complete(DateOnly date)
        {
            return partial?.Contains(date) == true ? null : values.GetValueOrDefault(date);
        }

        decimal? Reference(DateOnly end)
        {
            if (rule.Kind is not ("change" or "baseline"))
                return null;
            decimal total = 0;
            for (var index = 1; index <= rule.WindowDays; index++)
            {
                if (Complete(end.AddDays(-index)) is not decimal item)
                    return null;
                total += item / rule.WindowDays;
            }
            return total;
        }

        var value = Complete(day);
        var reference = Reference(day);
        var violation = partial?.Contains(day) == true ? null : rule.Breach(value, reference, goal);
        var streak = violation.HasValue ? 1 : 0;
        var limit = violation == true ? rule.Consecutive : rule.Recovery;
        while (streak > 0 && streak < limit)
        {
            var prior = day.AddDays(-streak);
            if (partial?.Contains(prior) == true ||
                rule.Breach(Complete(prior), Reference(prior), goal) != violation)
                break;
            streak++;
        }
        return new(day, value, reference, violation, streak);
    }

    /// <summary>
    /// Applies asymmetric opening and recovery windows.
    /// </summary>
    /// <param name="rule">
    /// Current monitoring policy.
    /// </param>
    /// <param name="open">
    /// Whether an incident is open.
    /// </param>
    /// <returns>
    /// Whether the incident should remain active.
    /// </returns>
    public bool Active(AlertRule rule, bool open) => rule.Enabled && (Violation switch
    {
        true => open || Streak >= rule.Consecutive,
        false => open && Streak < rule.Recovery,
        null => open
    });
}

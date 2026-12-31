namespace MetricHarbor.Models;

/// <summary>
/// Selects the completed reporting period and the next two run dates.
/// </summary>
/// <param name="Frequency">
/// Weekly from Monday or monthly from the first.
/// </param>
/// <param name="Enabled">
/// Whether automatic drafts are enabled.
/// </param>
public sealed record ReviewCadence(string Frequency, bool Enabled)
{
    /// <summary>
    /// Finds the most recent local reporting boundary.
    /// </summary>
    /// <param name="today">
    /// Local reporting day.
    /// </param>
    /// <returns>
    /// Start of this week or month.
    /// </returns>
    public DateOnly Boundary(DateOnly today) => Frequency switch
    {
        "weekly" => today.AddDays(-((int)today.DayOfWeek + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK),
        "monthly" => new DateOnly(today.Year, today.Month, 1),
        _ => throw new Rejection("invalid_period")
    };

    /// <summary>
    /// Moves by one complete reporting period.
    /// </summary>
    /// <param name="boundary">
    /// Exclusive reporting cutoff.
    /// </param>
    /// <param name="forward">
    /// Choose the next period instead of the prior one.
    /// </param>
    /// <returns>
    /// Adjacent local boundary.
    /// </returns>
    public DateOnly Shift(DateOnly boundary, bool forward)
    {
        var step = forward ? 1 : -1;
        return Frequency switch
        {
            "weekly" => boundary.AddDays(step * DAYS_PER_WEEK),
            "monthly" => boundary.AddMonths(step),
            _ => throw new Rejection("invalid_period")
        };
    }

    private const int DAYS_PER_WEEK = 7;
}

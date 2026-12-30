namespace MetricHarbor.Models;

/// <summary>
/// Policy for a single published metric version, evaluated on completed dataset days.
/// </summary>
/// <param name="Kind">
/// Comparison operator.
/// </param>
/// <param name="Threshold">
/// Bound or absolute percentage movement.
/// </param>
/// <param name="Severity">
/// Warning or critical.
/// </param>
/// <param name="Enabled">
/// Whether to evaluate this rule.
/// </param>
/// <param name="WindowDays">
/// Days in the trailing baseline.
/// </param>
/// <param name="Consecutive">
/// Required violation streak.
/// </param>
/// <param name="Recovery">
/// Required passing streak.
/// </param>
public sealed record AlertRule(string Kind, decimal? Threshold, string Severity, bool Enabled,
    int WindowDays = 1, int Consecutive = 1, int Recovery = 1)
{
    /// <summary>
    /// Rejects inconsistent rules before installation.
    /// </summary>
    /// <param name="goal">
    /// Pinned metric target if configured.
    /// </param>
    public void Validate(MetricGoal? goal)
    {
        if (WindowDays is < 1 or > MAX_BASELINE || Consecutive is < 1 or > MAX_STREAK ||
            Recovery is < 1 or > MAX_STREAK || (Kind == "baseline" ? WindowDays < 2 : WindowDays != 1))
            throw new Rejection("invalid_request");
        if (Severity is not ("warning" or "critical") || !(Kind switch
        {
            "above" or "below" => Threshold.HasValue,
            "target" => goal != null && Threshold == null,
            "missing" => Threshold == null,
            "change" or "baseline" => Threshold > 0,
            _ => false
        }))
            throw new Rejection("invalid_request");
    }

    /// <summary>
    /// Classifies a daily observation without imputing zero.
    /// </summary>
    /// <param name="value">
    /// Daily observation.
    /// </param>
    /// <param name="reference">
    /// Reference observation.
    /// </param>
    /// <param name="goal">
    /// Pinned target.
    /// </param>
    /// <returns>
    /// True for a violation, false for a pass and null for insufficient data.
    /// </returns>
    public bool? Breach(decimal? value, decimal? reference, MetricGoal? goal)
    {
        if (Kind == "missing")
            return !value.HasValue;
        if (!value.HasValue)
            return null;
        return Kind switch
        {
            "above" => value > Threshold,
            "below" => value < Threshold,
            "target" => !goal?.Meets(value),
            "change" or "baseline" when reference is not null and not 0 =>
                Moved(value.Value, reference.Value, Threshold!.Value),
            _ => null
        };
    }

    private static bool Moved(decimal value, decimal reference, decimal threshold)
    {
        try
        {
            return Math.Abs((value - reference) / reference) * PERCENT >= threshold;
        }
        catch (OverflowException)
        {
            return Math.Abs(((double)value - (double)reference) / (double)reference) * PERCENT
                >= (double)threshold;
        }
    }

    private const int MAX_BASELINE = 60;
    private const int MAX_STREAK = 30;
    private const int PERCENT = 100;
}

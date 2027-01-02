namespace MetricHarbor.Models;

/// <summary>
/// A combined value with an explicit reason when combination is unsafe.
/// </summary>
/// <param name="Reading">
/// Exact result, including ratio inputs where applicable.
/// </param>
/// <param name="Reason">
/// Stable reason that a result is withheld.
/// </param>
public sealed record PortfolioTotal(Point? Reading, string? Reason)
{
    /// <summary>
    /// Combines only like-for-like totals with complete daily coverage.
    /// </summary>
    /// <param name="entries">
    /// Published results in the same snapshot.
    /// </param>
    /// <param name="disjoint">
    /// Explicit confirmation of non-overlapping populations.
    /// </param>
    /// <returns>
    /// A supported total or a refusal.
    /// </returns>
    public static PortfolioTotal Combine(IReadOnlyList<PortfolioEntry> entries, bool disjoint)
    {
        if (PortfolioEntry.Difference(entries) is { } reason)
            return new(null, reason);
        if (entries.Any(e => !e.QualityVerified))
            return new(null, "quality");
        if (!disjoint)
            return new(null, "unconfirmed");
        if (entries.Any(e => e.Total.Stale || e.Total.LastImportedAt == null))
            return new(null, "freshness");
        if (entries.Any(e => !Complete(e)))
            return new(null, "coverage");
        if (entries.Any(e => e.MissingInputs))
            return new(null, "missing_inputs");
        var metric = entries[0].Definition;
        try
        {
            if (metric.Aggregation == MetricDefinition.RATIO)
                return Ratio(entries);
            if (!metric.IsAdditive() || !HasQuantityUnit(metric.Unit))
                return new(null, "non_additive");
            return new(new(null, null, entries.Sum(e => e.Total.Points[0].Value!.Value)), null);
        }
        catch (OverflowException)
        {
            return new(null, "range");
        }
    }

    // Only canonical quantity units opt into addition. Unknown or derived units stay separate.
    private static bool HasQuantityUnit(string unit) => unit.Trim().ToLowerInvariant() is
        "items" or "events" or "orders" or "releases" or "tasks" or "requests" or "incidents" or
        "cases" or "tickets" or "records" or "rows" or "changes" or "units" or "count" or
        "bytes" or "kb" or "mb" or "gb" or "seconds" or "minutes" or "hours" or "days" or
        "usd" or "eur" or "gbp";

    private static bool Complete(PortfolioEntry e)
    {
        var days = e.Total.To.DayNumber - e.Total.From.DayNumber;
        return e.Total.Points is [{ Value: not null, Gap: false }] &&
            e.Days.Points.Length == days && e.Days.Points.All(p => p.Value != null && !p.Gap) &&
            e.Days.Points.Select(p => p.Date).Distinct().Count() == days;
    }

    private static PortfolioTotal Ratio(IReadOnlyList<PortfolioEntry> entries)
    {
        decimal numerator = 0;
        decimal denominator = 0;
        var culture = System.Globalization.CultureInfo.InvariantCulture;
        foreach (var item in entries)
        {
            var rate = item.Total.Points[0].Rate;
            if (rate is not { Excluded: 0 } ||
                !decimal.TryParse(rate.Numerator, culture, out var top) ||
                !decimal.TryParse(rate.Denominator, culture, out var bottom) || bottom == 0)
                return new(null, "incomplete_pairs");
            numerator += top;
            denominator += bottom;
        }
        if (denominator == 0)
            return new(null, "zero_denominator");
        try
        {
            return new(RateInputs.Percentage(null, null, numerator, denominator, 0), null);
        }
        catch (Rejection failure) when (failure.Code == "too_large")
        {
            return new(null, "range");
        }
    }
}

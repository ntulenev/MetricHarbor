namespace MetricHarbor.Models;

/// <summary>
/// One verified publication and its readings from the same database snapshot.
/// </summary>
/// <param name="Selection">
/// Requested project and metric pin.
/// </param>
/// <param name="Revision">
/// Current dashboard revision.
/// </param>
/// <param name="Definition">
/// Authorized calculation for server comparison.
/// </param>
/// <param name="Total">
/// Unfiltered range total.
/// </param>
/// <param name="Days">
/// Local daily readings for coverage and trends.
/// </param>
public sealed record PortfolioEntry(
    PortfolioSelection Selection, long Revision, MetricDefinition Definition, Series Total, Series Days)
{
    /// <summary>
    /// Matching published page and restrictions for dashboard navigation.
    /// </summary>
    public PortfolioSource? Source
    {
        get; init;
    }

    /// <summary>
    /// Whether an aggregated sum omitted a matching value in this comparison.
    /// </summary>
    public bool MissingInputs => Total.Points.Any(p => p.MissingSummand) ||
        Days.Points.Any(p => p.MissingSummand);

    /// <summary>
    /// Indicates whether the applicable delivery checks allow combination.
    /// </summary>
    public bool QualityVerified { get; init; } = true;

    /// <summary>
    /// Identifies the monitoring state without exposing group names or operator notes.
    /// </summary>
    public string QualityState { get; init; } = "off";

    /// <summary>
    /// Indicates when the current monitoring scope starts in the dataset calendar.
    /// </summary>
    public DateOnly? MonitoredFrom
    {
        get; init;
    }

    /// <summary>
    /// Checks calculation semantics before reporting whether values are comparable.
    /// </summary>
    /// <param name="entries">
    /// Authorized results for one request.
    /// </param>
    /// <returns>
    /// First difference or no mismatch.
    /// </returns>
    public static string? Difference(IReadOnlyList<PortfolioEntry> entries)
    {
        const int MIN_PROJECTS = 2;
        if (entries.Count < MIN_PROJECTS)
            return "one_project";
        var first = entries[0].Definition;
        foreach (var item in entries)
        {
            var next = item.Definition;
            if (first.Unit != next.Unit)
                return "unit";
            if (first.Aggregation != next.Aggregation)
                return "aggregation";
            if (first.Schema.Grain != next.Schema.Grain)
                return "grain";
            if (first.Schema.TimeZone != next.Schema.TimeZone)
                return "calendar";
            if (first.Version != next.Version)
                return "version";
            if (first.Key != next.Key || first.Name != next.Name || first.Description != next.Description ||
                first.Precision != next.Precision || first.Schema.Key != next.Schema.Key)
                return "definition";
            if (item.InputDifference(first) != null)
                return "fields";
            if (item.Total.Filters.Count > 0 || item.Total.AnyOf?.Count > 0 || item.Total.EmptyIntersection ||
                item.Total.From != entries[0].Total.From || item.Total.To != entries[0].Total.To)
                return "filters";
        }
        return null;
    }

    /// <summary>
    /// Describes the first differing calculation input without publishing private field values.
    /// </summary>
    /// <param name="reference">
    /// First authorized publication in this comparison.
    /// </param>
    /// <returns>
    /// An explanation code or null for matching input roles.
    /// </returns>
    public string? InputDifference(MetricDefinition reference)
    {
        if (Definition.ValueField != reference.ValueField)
            return "measure";
        if (Definition.DenominatorField != reference.DenominatorField)
            return "denominator";
        if (Definition.WeightField != reference.WeightField)
            return "weights";
        if (Definition.Condition != reference.Condition)
            return "condition";
        if (!Definition.Dimensions.SequenceEqual(reference.Dimensions))
            return "dimensions";
        return SameFields(reference, Definition) ? null : "schema";
    }

    private static bool SameFields(MetricDefinition first, MetricDefinition next)
    {
        var other = next.Schema.Fields;
        return first.Schema.Fields.Length == other.Length && first.Schema.Fields.All(field =>
            other.Any(f => f.Key == field.Key && f.Type == field.Type && f.Name == field.Name &&
                f.Required == field.Required && f.Prepared == field.Prepared && f.KeyPart == field.KeyPart &&
                f.Allowed.SequenceEqual(field.Allowed)));
    }
}

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Binds a calculation to an immutable schema and permitted breakdowns.
/// </summary>
public sealed class MetricDefinition
{
    /// <summary>
    /// Validates a metric revision before use or persistence.
    /// </summary>
    /// <param name="id">
    /// Stable identity.
    /// </param>
    /// <param name="key">
    /// Immutable code.
    /// </param>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="description">
    /// Purpose.
    /// </param>
    /// <param name="owner">
    /// Responsible person.
    /// </param>
    /// <param name="schema">
    /// Source schema.
    /// </param>
    /// <param name="valueField">
    /// Numeric field.
    /// </param>
    /// <param name="aggregation">
    /// Calculation.
    /// </param>
    /// <param name="unit">
    /// Unit of measure.
    /// </param>
    /// <param name="precision">
    /// Decimal places.
    /// </param>
    /// <param name="dimensions">
    /// Permitted dimensions.
    /// </param>
    /// <param name="version">
    /// Definition version.
    /// </param>
    /// <param name="freshnessHours">
    /// Maximum age in hours.
    /// </param>
    /// <param name="goal">
    /// Optional target in this revision's unit.
    /// </param>
    /// <param name="denominatorField">
    /// Denominator paired with the value field for a ratio of sums.
    /// </param>
    /// <param name="category">
    /// Optional category of this revision.
    /// </param>
    /// <param name="weightField">
    /// Numeric weight column for weighted averages.
    /// </param>
    /// <param name="condition">
    /// Equality test applied to each observation within a conditional calculation.
    /// </param>
    public MetricDefinition(MetricId id, MetricKey key, string name, string description, string owner,
        Dataset schema, FieldKey? valueField, string aggregation, string unit, int precision,
        ImmutableArray<FieldKey> dimensions, int version, int? freshnessHours, MetricGoal? goal = null,
        FieldKey? denominatorField = null, string? category = null, FieldKey? weightField = null,
        MetricCondition? condition = null)
    {
        const int MAX_PRECISION = 12;
        if (id == null || key == null || schema == null || schema.Archived || version < 1 ||
            precision is < 0 or > MAX_PRECISION || freshnessHours <= 0)
            throw new Rejection("invalid_metric");
        var field = schema.Fields.FirstOrDefault(f => f.Key == valueField);
        var denominator = schema.Fields.FirstOrDefault(f => f.Key == denominatorField);
        if (aggregation == RATIO ? unit != "%" || denominatorField == valueField ||
            denominator is not { Type: "number", Prepared: false } : denominatorField != null)
            throw new Rejection("incompatible_aggregation");
        var weight = schema.Fields.FirstOrDefault(f => f.Key == weightField);
        if (aggregation == WEIGHTED ? weightField == valueField ||
            weight is not { Type: "number", Prepared: false } : weightField != null)
            throw new Rejection("incompatible_aggregation");
        if ((aggregation is COUNT_IF or SUM_IF) != (condition != null) ||
            aggregation == PERCENT_OF_TOTAL && unit != "%")
            throw new Rejection("incompatible_aggregation");
        var valid = aggregation switch
        {
            "countRows" => true,
            COUNT_IF => valueField == null,
            DISTINCT => field is { Prepared: false },
            "prepared" => field?.Type == "number",
            "sum" or "avg" or "min" or "max" or "last" or RATIO or WEIGHTED or SUM_IF or
                PERCENT_OF_TOTAL => field is { Type: "number", Prepared: false },
            _ => Percentile(aggregation) != null && field is { Type: "number", Prepared: false }
        };
        if (!valid)
            throw new Rejection("incompatible_aggregation");
        WeightField = weightField;
        Condition = condition?.Bind(schema);
        if (dimensions.IsDefault || dimensions.Distinct().Count() != dimensions.Length || dimensions.Any(k =>
            !schema.Fields.Any(f => f.Key == k)))
            throw new Rejection("invalid_dimension");
        Id = id;
        Key = key;
        Name = Label.Require(name);
        Description = description;
        Owner = Label.Require(owner);
        Category = category == null ? null : Label.Require(category);
        Schema = schema;
        ValueField = aggregation == "countRows" ? null : valueField;
        Aggregation = aggregation;
        Unit = Label.Require(unit);
        Precision = precision;
        Dimensions = dimensions;
        Version = version;
        FreshnessHours = freshnessHours;
        Goal = goal;
        DenominatorField = denominatorField;
    }

    /// <summary>
    /// Limits visitor metadata to dimensions used by the approved readings of this revision.
    /// </summary>
    /// <param name="readings">
    /// Visible readings on both axes of the selected publication.
    /// </param>
    /// <returns>
    /// The metric with only linked, local and grouping dimensions exposed.
    /// </returns>
    public MetricDefinition ForVisitor(IEnumerable<Widget> readings)
    {
        var used = readings.Where(w => w.MetricId == Id && w.MetricVersion == Version).ToArray();
        if (used.Length == 0)
            throw new Rejection("not_found");
        var links = used.SelectMany(w => w.LinkedFields()).ToHashSet();
        links.UnionWith(used.Select(w => w.LocalField).OfType<FieldId>());
        var keys = Schema.Fields.Where(f => links.Contains(f.Id)).Select(f => f.Key).ToHashSet();
        keys.UnionWith(used.Select(w => w.GroupBy).OfType<FieldKey>());
        return new MetricDefinition(Id, Key, Name, Description, Owner, Schema, ValueField,
            Aggregation, Unit, Precision, [.. Dimensions.Where(keys.Contains)], Version,
            FreshnessHours, Goal, DenominatorField, Category, WeightField, Condition);
    }

    /// <summary>
    /// Numeric weight paired with each value before aggregation.
    /// </summary>
    public FieldKey? WeightField
    {
        get;
    }

    /// <summary>
    /// Exact match applied after the external filters.
    /// </summary>
    public MetricCondition? Condition
    {
        get;
    }

    /// <summary>
    /// Optional category shared with readers of the definition.
    /// </summary>
    public string? Category
    {
        get;
    }

    /// <summary>
    /// Denominator field of an optional percentage calculation.
    /// </summary>
    public FieldKey? DenominatorField
    {
        get;
    }

    /// <summary>
    /// Optional shared target in the metric unit.
    /// </summary>
    public MetricGoal? Goal
    {
        get;
    }

    /// <summary>
    /// Id for this metric version.
    /// </summary>
    public MetricId Id
    {
        get;
    }
    /// <summary>
    /// Key for this metric version.
    /// </summary>
    public MetricKey Key
    {
        get;
    }
    /// <summary>
    /// Name for this metric version.
    /// </summary>
    public string Name
    {
        get;
    }
    /// <summary>
    /// Description for this metric version.
    /// </summary>
    public string Description
    {
        get;
    }
    /// <summary>
    /// Owner for this metric version.
    /// </summary>
    public string Owner
    {
        get;
    }
    /// <summary>
    /// Schema for this metric version.
    /// </summary>
    public Dataset Schema
    {
        get;
    }
    /// <summary>
    /// Value Field for this metric version.
    /// </summary>
    public FieldKey? ValueField
    {
        get;
    }
    /// <summary>
    /// Aggregation for this metric version.
    /// </summary>
    public string Aggregation
    {
        get;
    }
    /// <summary>
    /// Unit for this metric version.
    /// </summary>
    public string Unit
    {
        get;
    }
    /// <summary>
    /// Precision for this metric version.
    /// </summary>
    public int Precision
    {
        get;
    }
    /// <summary>
    /// Dimensions for this metric version.
    /// </summary>
    public ImmutableArray<FieldKey> Dimensions
    {
        get;
    }
    /// <summary>
    /// Version for this metric version.
    /// </summary>
    public int Version
    {
        get;
    }
    /// <summary>
    /// Freshness Hours for this metric version.
    /// </summary>
    public int? FreshnessHours
    {
        get;
    }
    /// <summary>
    /// Checks filters and grouping against the metric definition.
    /// </summary>
    /// <param name="query">
    /// Proposed read.
    /// </param>
    public void Check(MetricQuery query)
    {
        if (query.To <= query.From || query.Interval is not ("total" or "day" or "week" or "month" or "hour"))
            throw new Rejection("invalid_period");
        if (query.AnyOf != null && query.AnyOf.Any(pair => pair.Value.IsDefaultOrEmpty ||
            pair.Value.Length > MAX_SELECTIONS || query.Filters.ContainsKey(pair.Key) ||
            !Dimensions.Contains(new(pair.Key))))
            throw new Rejection("invalid_dimension");
        if (query.GroupBy != null && !Dimensions.Contains(query.GroupBy) || query.Filters.Keys.Any(k =>
            !Dimensions.Contains(new(k))))
            throw new Rejection("invalid_dimension");
    }

    /// <summary>
    /// Identifies measures whose disjoint groups can be summed without changing their meaning.
    /// </summary>
    /// <returns>
    /// True for row counts and sums, including those with a row condition.
    /// </returns>
    public bool IsAdditive() => Aggregation is "sum" or "countRows" or SUM_IF or COUNT_IF;

    /// <summary>
    /// Maps approved percentile names to a continuous quantile fraction.
    /// </summary>
    /// <param name="aggregation">
    /// Calculation identifier from the metric revision.
    /// </param>
    /// <returns>
    /// The quantile between zero and one, or null for a different calculation.
    /// </returns>
    public static decimal? Percentile(string aggregation) => aggregation switch
    {
        "median" or "p50" => 0.50m,
        "p75" => 0.75m,
        "p90" => 0.90m,
        "p95" => 0.95m,
        "p99" => 0.99m,
        _ => null
    };

    /// <summary>
    /// Counts non-null unique values in each group.
    /// </summary>
    public const string DISTINCT = "countDistinct";

    /// <summary>
    /// Calculates an average over complete value and weight pairs.
    /// </summary>
    public const string WEIGHTED = "weightedAvg";

    /// <summary>
    /// Counts rows that meet the metric's condition.
    /// </summary>
    public const string COUNT_IF = "countIf";

    /// <summary>
    /// Adds values from rows that meet the metric's condition.
    /// </summary>
    public const string SUM_IF = "sumIf";

    /// <summary>
    /// Compares the group sum with the filtered sum for its time bucket.
    /// </summary>
    public const string PERCENT_OF_TOTAL = "percentOfTotal";

    /// <summary>
    /// Aggregation that divides two sums over the same complete pairs.
    /// </summary>
    public const string RATIO = "ratioOfSums";
    /// <summary>
    /// Maximum distinct values accepted for a single dimension.
    /// </summary>
    public const int MAX_SELECTIONS = 50;
}

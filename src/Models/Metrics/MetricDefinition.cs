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
    public MetricDefinition(MetricId id, MetricKey key, string name, string description, string owner,
        Dataset schema, FieldKey? valueField, string aggregation, string unit, int precision,
        ImmutableArray<FieldKey> dimensions, int version, int? freshnessHours, MetricGoal? goal = null,
        FieldKey? denominatorField = null, string? category = null)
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
        if (aggregation is not ("sum" or "countRows" or "avg" or "min" or "max" or "last" or
            "prepared" or RATIO) ||
           aggregation != "countRows" && (field?.Type != "number" || field.Prepared &&
               aggregation != "prepared"))
            throw new Rejection("incompatible_aggregation");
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
    /// Aggregation that divides two sums over the same complete pairs.
    /// </summary>
    public const string RATIO = "ratioOfSums";
    /// <summary>
    /// Maximum distinct values accepted for a single dimension.
    /// </summary>
    public const int MAX_SELECTIONS = 50;
}

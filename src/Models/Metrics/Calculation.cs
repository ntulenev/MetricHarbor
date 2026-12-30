using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Proposed catalog settings before binding to an authorized schema.
/// </summary>
/// <param name="Key">
/// Metric code.
/// </param>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="Description">
/// Description.
/// </param>
/// <param name="Owner">
/// Responsible user.
/// </param>
/// <param name="DatasetId">
/// Source dataset.
/// </param>
/// <param name="ValueField">
/// Value column.
/// </param>
/// <param name="Aggregation">
/// Aggregation.
/// </param>
/// <param name="Unit">
/// Unit.
/// </param>
/// <param name="Precision">
/// Display scale.
/// </param>
/// <param name="Dimensions">
/// Allowed breakdowns.
/// </param>
/// <param name="FreshnessHours">
/// Freshness window.
/// </param>
/// <param name="Goal">
/// Optional target for this revision.
/// </param>
/// <param name="DenominatorField">
/// Optional same-dataset denominator for a percentage.
/// </param>
/// <param name="Category">
/// Optional category for the metric catalog.
/// </param>
/// <param name="WeightField">
/// Ordinary numeric column providing observation weights.
/// </param>
/// <param name="Condition">
/// Optional equality condition for a conditional sum or count.
/// </param>
public sealed record Calculation(MetricKey Key, string Name, string Description, string Owner,
    DatasetId DatasetId, FieldKey? ValueField, string Aggregation, string Unit, int Precision,
    ImmutableArray<FieldKey> Dimensions, int? FreshnessHours = null, MetricGoal? Goal = null,
    FieldKey? DenominatorField = null, string? Category = null, FieldKey? WeightField = null,
    MetricCondition? Condition = null);

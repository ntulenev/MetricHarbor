using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Describes the calculation and compatible dimensions a layout slot needs.
/// </summary>
/// <param name="Key">
/// Informational metric code, never a binding.
/// </param>
/// <param name="Name">
/// Published metric label.
/// </param>
/// <param name="Unit">
/// Expected measurement unit.
/// </param>
/// <param name="Aggregation">
/// Expected calculation.
/// </param>
/// <param name="Grain">
/// Expected temporal grain.
/// </param>
/// <param name="Goal">
/// Target shown by the publication, if any.
/// </param>
/// <param name="Fields">
/// Only the dimensions referenced by layout bindings.
/// </param>
public sealed record TemplateMetric(MetricKey Key, string Name, string Unit, string Aggregation,
    string Grain, MetricGoal? Goal, ImmutableArray<TemplateField> Fields)
{
    /// <summary>
    /// Resolves a specific local metric and validates its dimension mappings.
    /// </summary>
    /// <param name="binding">
    /// Explicit local choices in field order.
    /// </param>
    /// <param name="metric">
    /// Pinned destination definition.
    /// </param>
    /// <returns>
    /// Compatible fields keyed by template code.
    /// </returns>
    public ImmutableDictionary<FieldKey, Field> Resolve(MetricBinding binding, MetricDefinition metric)
    {
        if (binding.Id != metric.Id || binding.Version != metric.Version || Key == null)
            throw new Rejection("unknown_metric");
        if (Unit != metric.Unit || Aggregation != metric.Aggregation)
            throw new Rejection("incompatible_aggregation");
        if (Grain != metric.Schema.Grain)
            throw new Rejection("incompatible_grain");
        if (Fields.IsDefault || binding.Fields.IsDefault || Fields.Length != binding.Fields.Length ||
            binding.Fields.Distinct().Count() != Fields.Length)
            throw new Rejection("invalid_dimension");
        var pairs = ImmutableDictionary.CreateBuilder<FieldKey, Field>();
        for (var index = 0; index < Fields.Length; index++)
        {
            var required = Fields[index];
            var field = metric.Schema.Fields.SingleOrDefault(f => f.Id == binding.Fields[index]);
            if (required?.Key == null || field == null || field.Type != required.Type ||
                !metric.Dimensions.Contains(field.Key) || !pairs.TryAdd(required.Key, field))
                throw new Rejection("invalid_dimension");
        }
        return pairs.ToImmutable();
    }
}

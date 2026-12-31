namespace MetricHarbor.Models;

/// <summary>
/// Matches a single canonical observation value within an already filtered population.
/// </summary>
/// <param name="Field">
/// Source column to compare.
/// </param>
/// <param name="EqualsValue">
/// Exact value to select, interpreted using the source column type.
/// </param>
public sealed record MetricCondition(FieldKey Field, string EqualsValue)
{
    /// <summary>
    /// Checks the column and normalizes its value using the pinned schema.
    /// </summary>
    /// <param name="schema">
    /// Metric source revision.
    /// </param>
    /// <returns>
    /// The condition with a canonical comparison value.
    /// </returns>
    internal MetricCondition Bind(Dataset schema)
    {
        var field = schema.Fields.FirstOrDefault(f => f.Key == Field);
        if (field == null || field.Prepared || string.IsNullOrEmpty(EqualsValue) ||
            field.Canonical(EqualsValue) is not { } value || !field.Allows(value))
            throw new Rejection("incompatible_aggregation");
        return this with
        {
            EqualsValue = value
        };
    }
}

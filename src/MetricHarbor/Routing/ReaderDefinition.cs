using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Describes the visible metric definition for signed-in readers.
/// </summary>
/// <param name="Id">
/// Stable metric identity.
/// </param>
/// <param name="Key">
/// Lookup key.
/// </param>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="Category">
/// Optional catalog group.
/// </param>
/// <param name="Version">
/// Pinned version.
/// </param>
/// <param name="Aggregation">
/// Calculation applied to observations.
/// </param>
/// <param name="Unit">
/// Display unit.
/// </param>
/// <param name="Precision">
/// Decimal places shown.
/// </param>
/// <param name="Dimensions">
/// Reporting dimensions.
/// </param>
/// <param name="FreshnessHours">
/// Optional freshness target in hours.
/// </param>
/// <param name="Schema">
/// Visible schema.
/// </param>
/// <param name="Goal">
/// Optional performance goal.
/// </param>
/// <param name="Owner">
/// Responsible team.
/// </param>
/// <param name="Description">
/// Explanation of this metric.
/// </param>
internal sealed record ReaderDefinition(MetricId Id, MetricKey Key, string Name, string? Category,
    int Version, string Aggregation, string Unit, int Precision, ImmutableArray<FieldKey> Dimensions,
    int? FreshnessHours, ReaderSchema Schema, MetricGoal? Goal, string Owner, string Description)
{
    /// <summary>
    /// Projects only the approved reporting fields of a pinned metric.
    /// </summary>
    /// <param name="metric">
    /// Authorized metric definition.
    /// </param>
    /// <returns>
    /// Reader metadata without ingestion rules or non-reporting fields.
    /// </returns>
    internal static ReaderDefinition From(MetricDefinition metric) =>
        new(metric.Id, metric.Key, metric.Name, metric.Category, metric.Version, metric.Aggregation,
            metric.Unit, metric.Precision, metric.Dimensions, metric.FreshnessHours,
            new(metric.Schema.TimeZone, [.. metric.Schema.Fields
                .Where(field => metric.Dimensions.Contains(field.Key))
                .Select(field => new ReaderDimension(field.Id, field.Key, field.Name, field.Type,
                    field.Allowed))]), metric.Goal, metric.Owner, metric.Description);
}

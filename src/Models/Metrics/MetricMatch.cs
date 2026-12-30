using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// One authorized discovery result with publication impact and delivery status.
/// </summary>
/// <param name="Metric">
/// Visible version of the metric.
/// </param>
/// <param name="Current">
/// Most recent version available to this audience.
/// </param>
/// <param name="Delivered">
/// Latest successful delivery for the pinned dataset.
/// </param>
/// <param name="Publications">
/// Published dashboards in scope that reference this exact metric version.
/// </param>
public sealed record MetricMatch(MetricDefinition Metric, int Current, DateTime? Delivered,
    ImmutableArray<MetricPublication> Publications);

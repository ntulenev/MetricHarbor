namespace MetricHarbor.Models;

/// <summary>
/// An independently authorized metric pin on the right axis of a chart.
/// </summary>
/// <param name="Id">
/// Separate reading identifier in the combined page response.
/// </param>
/// <param name="MetricId">
/// Right metric identity.
/// </param>
/// <param name="MetricVersion">
/// Pinned metric version.
/// </param>
public sealed record AxisBinding(WidgetId Id, MetricId MetricId, int MetricVersion);

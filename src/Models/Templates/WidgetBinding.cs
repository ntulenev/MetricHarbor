namespace MetricHarbor.Models;

/// <summary>
/// Destination-only restrictions and actions kept outside the portable layout.
/// </summary>
/// <param name="LocalValue">
/// Explicit replacement for a removed local filter value.
/// </param>
/// <param name="Detail">
/// Selected destination publication for an external link.
/// </param>
public sealed record WidgetBinding(string? LocalValue, DetailLink? Detail);

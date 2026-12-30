using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// The events attached to a published chart.
/// </summary>
/// <param name="Id">
/// Chart identifier.
/// </param>
/// <param name="Title">
/// Chart title.
/// </param>
/// <param name="Annotations">
/// Visible dated events.
/// </param>
public sealed record WidgetEvents(WidgetId Id, string Title, ImmutableArray<ChartAnnotation> Annotations);

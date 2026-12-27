using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Label or archive change.
/// </summary>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="Archived">
/// Archive status.
/// </param>
public sealed record SchemaChange(string? Name, bool? Archived);

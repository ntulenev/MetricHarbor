using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Schema wizard submission.
/// </summary>
/// <param name="Key">
/// Dataset code.
/// </param>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="TimeZone">
/// Calendar zone.
/// </param>
/// <param name="Grain">
/// Time step.
/// </param>
/// <param name="Fields">
/// Extra fields.
/// </param>
public sealed record SchemaInput(string Key, string Name, string TimeZone, string Grain,
    ColumnInput[] Fields);

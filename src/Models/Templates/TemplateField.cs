namespace MetricHarbor.Models;

/// <summary>
/// A dimension needed by the layout, with no private values or source identities.
/// </summary>
/// <param name="Key">
/// Template dimension code.
/// </param>
/// <param name="Name">
/// Published dimension label.
/// </param>
/// <param name="Type">
/// Required data type.
/// </param>
public sealed record TemplateField(FieldKey Key, string Name, string Type);

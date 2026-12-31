namespace MetricHarbor;

/// <summary>
/// Lists the visitor choices an administrator can review before granting access.
/// </summary>
/// <param name="Name">
/// Display name of the filter field.
/// </param>
/// <param name="Values">
/// Observed choices within the proposed publication scope.
/// </param>
internal sealed record VisitorFilterPreview(string Name, string[] Values);

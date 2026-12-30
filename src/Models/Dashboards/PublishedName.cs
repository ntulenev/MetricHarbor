namespace MetricHarbor.Models;

/// <summary>
/// Identifies a published dashboard without loading its widgets or draft.
/// </summary>
/// <param name="Id">
/// Stable dashboard identity.
/// </param>
/// <param name="Name">
/// Display name from the current publication.
/// </param>
public sealed record PublishedName(DashboardId Id, string Name);

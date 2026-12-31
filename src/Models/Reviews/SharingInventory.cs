namespace MetricHarbor.Models;

/// <summary>
/// Project scope visible to an administrator during sharing review.
/// </summary>
/// <param name="Enabled">
/// Current project switch.
/// </param>
/// <param name="Revision">
/// Version for concurrent review.
/// </param>
/// <param name="Dashboards">
/// Current published revisions.
/// </param>
public sealed record SharingInventory(bool Enabled, long Revision,
    System.Collections.Immutable.ImmutableArray<SharingEntry> Dashboards);

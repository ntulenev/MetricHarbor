namespace MetricHarbor.Models;

/// <summary>
/// Publication dependencies to review before switching public links.
/// </summary>
/// <param name="Dashboard">
/// Published dashboard.
/// </param>
/// <param name="Name">
/// Publication name.
/// </param>
/// <param name="Revision">
/// Exact revision under review.
/// </param>
/// <param name="Widgets">
/// Widget count.
/// </param>
/// <param name="Metrics">
/// Number of metric versions.
/// </param>
/// <param name="Records">
/// Record links requiring review.
/// </param>
/// <param name="Targets">
/// Other dashboards addressed by drill-downs.
/// </param>
public sealed record SharingEntry(DashboardId Dashboard, string Name, long Revision, int Widgets,
    int Metrics, int Records, System.Collections.Immutable.ImmutableArray<DashboardId> Targets);

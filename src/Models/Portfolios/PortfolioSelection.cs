namespace MetricHarbor.Models;

/// <summary>
/// A member-selected metric version pinned to a live dashboard.
/// </summary>
/// <param name="Project">
/// Project membership to verify.
/// </param>
/// <param name="Dashboard">
/// Dashboard that must still publish this metric.
/// </param>
/// <param name="Key">
/// Published calculation code.
/// </param>
/// <param name="Version">
/// Exact metric version.
/// </param>
public sealed record PortfolioSelection(ProjectId Project, DashboardId Dashboard, MetricKey Key, int Version);

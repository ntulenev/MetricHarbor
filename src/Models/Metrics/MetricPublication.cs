namespace MetricHarbor.Models;

/// <summary>
/// A visible dashboard using a pinned metric.
/// </summary>
/// <param name="Dashboard">
/// Stable dashboard identity.
/// </param>
/// <param name="Name">
/// Published dashboard name.
/// </param>
public sealed record MetricPublication(DashboardId Dashboard, string Name);

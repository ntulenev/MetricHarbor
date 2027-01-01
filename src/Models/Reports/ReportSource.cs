namespace MetricHarbor.Models;

/// <summary>
/// Names an accessible source for filtering the project report library.
/// </summary>
/// <param name="Dashboard">
/// Dashboard identity.
/// </param>
/// <param name="Page">
/// Page identity within this dashboard.
/// </param>
/// <param name="DashboardName">
/// Most recently captured dashboard name.
/// </param>
/// <param name="Title">
/// Most recently captured page title.
/// </param>
public sealed record ReportSource(DashboardId Dashboard, PageId Page, string DashboardName, string Title);

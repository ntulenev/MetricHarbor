namespace MetricHarbor.Models;

/// <summary>
/// One actionable report edition with dashboard-level delivery context.
/// </summary>
/// <param name="Id">
/// Edition requested by the reader.
/// </param>
/// <param name="Dashboard">
/// Source dashboard.
/// </param>
/// <param name="Page">
/// Source page.
/// </param>
/// <param name="Title">
/// Captured display title.
/// </param>
/// <param name="At">
/// Publication or capture time.
/// </param>
/// <param name="Incomplete">
/// Whether the captured values need review.
/// </param>
/// <param name="HasAlerts">
/// Whether this dashboard has an active alert.
/// </param>
/// <param name="HasIssues">
/// Whether a dashboard source has an open issue.
/// </param>
public sealed record ReviewNotice(EditionId Id, DashboardId Dashboard, PageId Page, string Title,
    DateTime At, bool Incomplete, bool HasAlerts, bool HasIssues);

namespace MetricHarbor.Models;

/// <summary>
/// Identifies one publication reviewed for anonymous access.
/// </summary>
/// <param name="Dashboard">
/// Project dashboard.
/// </param>
/// <param name="Revision">
/// Exact published revision.
/// </param>
public sealed record PublicationApproval(DashboardId Dashboard, long Revision);

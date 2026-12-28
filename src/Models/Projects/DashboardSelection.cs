namespace MetricHarbor.Models;

/// <summary>
/// A dashboard for history or configuration export.
/// </summary>
/// <param name="Dashboard">
/// Selected dashboard or all dashboards for export.
/// </param>
/// <param name="Before">
/// Exclusive history cursor.
/// </param>
public sealed record DashboardSelection(DashboardId? Dashboard, long? Before) : WorkspaceInput;

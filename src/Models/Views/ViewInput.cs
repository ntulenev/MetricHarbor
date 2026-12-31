namespace MetricHarbor.Models;

/// <summary>
/// Editable settings for a published page, without stored observations.
/// </summary>
/// <param name="Dashboard">
/// Target dashboard.
/// </param>
/// <param name="Page">
/// Page containing the linked widgets.
/// </param>
/// <param name="Name">
/// Reader-facing name.
/// </param>
/// <param name="Team">
/// Whether all current project members may open this selection.
/// </param>
/// <param name="Default">
/// Whether this is the owner's personal starting selection on the page.
/// </param>
/// <param name="Publication">
/// Dashboard revision reviewed when saving the view.
/// </param>
/// <param name="Selection">
/// Date policy and exact field selections.
/// </param>
public sealed record ViewInput(DashboardId Dashboard, PageId Page, string Name, bool Team,
    bool Default, long Publication, ViewSelection Selection);

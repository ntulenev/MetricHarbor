namespace MetricHarbor.Models;

/// <summary>
/// Identifies a published page without embedding any observation or filter values.
/// </summary>
/// <param name="Dashboard">
/// Stable destination dashboard in the source project.
/// </param>
/// <param name="Page">
/// Stable destination page within that publication.
/// </param>
public sealed record DetailLink(DashboardId Dashboard, PageId Page)
{
    /// <summary>
    /// Rejects missing destinations and groups that cannot be carried to the destination.
    /// </summary>
    /// <param name="target">
    /// Current publication or replacement design in the same project.
    /// </param>
    /// <param name="group">
    /// Stable dimension of the selected series, if grouped.
    /// </param>
    public void RequireTarget(Dashboard? target, FieldId? group)
    {
        if (target == null || target.Id != Dashboard)
            throw new Rejection("invalid_widget");
        var page = target.Design.Pages.SingleOrDefault(item => item.Id == Page);
        if (page == null || group != null && !page.Sections.SelectMany(section => section.Widgets)
            .Any(widget => widget.LinkedFields().Contains(group)))
            throw new Rejection("invalid_dimension");
    }
}

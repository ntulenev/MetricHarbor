using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Captures a page inside an authorized project write transaction.
/// </summary>
public interface IReportCapture
{
    /// <summary>
    /// Prepares one draft per request identity under the caller's project write lock.
    /// </summary>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="id">
    /// Stable capture and replay identity.
    /// </param>
    /// <param name="dashboard">
    /// Source dashboard.
    /// </param>
    /// <param name="page">
    /// Source page.
    /// </param>
    /// <param name="publication">
    /// Expected publication revision.
    /// </param>
    /// <param name="query">
    /// Resolved period and page filters.
    /// </param>
    /// <param name="actor">
    /// Authorized scheduler identity for the audit log.
    /// </param>
    /// <param name="viewName">
    /// Name of the team view authorizing scheduled capture.
    /// </param>
    /// <returns>
    /// The existing or new edition.
    /// </returns>
    Task<ReportEdition> CaptureAsync(ProjectId project, EditionId id, DashboardId dashboard,
        PageId page, long publication, MetricQuery query, string actor, string viewName);
}

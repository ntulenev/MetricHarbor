using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Manages authenticated project report drafts and reader-visible editions.
/// </summary>
public interface IReports
{
    /// <summary>
    /// Lists visible report metadata across published dashboard pages.
    /// </summary>
    /// <param name="actor">
    /// Authenticated caller.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="search">
    /// Selection and ordering.
    /// </param>
    /// <param name="window">
    /// Cursor and page size.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Authorized edition summaries.
    /// </returns>
    Task<ReportCatalog> CatalogAsync(Actor actor, ProjectId project, ReportSearch search,
        (int Cursor, int Limit) window, CancellationToken token);

    /// <summary>
    /// Prepares one draft from a published page.
    /// </summary>
    /// <param name="actor">
    /// Authenticated editor or reader.
    /// </param>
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
    /// <param name="previous">
    /// Published edition that this draft corrects.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// The edition and whether this operation created it.
    /// </returns>
    Task<(ReportEdition Edition, bool Created)> DraftAsync(Actor actor, ProjectId project,
        EditionId id,
        DashboardId dashboard, PageId page, long publication, MetricQuery query,
        EditionId? previous, CancellationToken token);

    /// <summary>
    /// Lists current page reports according to the reader's role.
    /// </summary>
    /// <param name="actor">
    /// Authenticated editor or reader.
    /// </param>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="dashboard">
    /// Source dashboard.
    /// </param>
    /// <param name="page">
    /// Source page.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Visible edition summaries, newest first.
    /// </returns>
    Task<ReportSummary[]> ListAsync(Actor actor, ProjectId project, DashboardId dashboard,
        PageId page, CancellationToken token);

    /// <summary>
    /// Reads a captured report or re-evaluates its selection without persisting it.
    /// </summary>
    /// <param name="actor">
    /// Authenticated editor or reader.
    /// </param>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="id">
    /// Stable capture and replay identity.
    /// </param>
    /// <param name="live">
    /// Whether to refresh the same pinned calculation.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Authorized page result.
    /// </returns>
    Task<ReportEdition> ReadAsync(Actor actor, ProjectId project, EditionId id, bool live,
        CancellationToken token);

    /// <summary>
    /// Publishes a retained draft after explicit review.
    /// </summary>
    /// <param name="actor">
    /// Authorized editor.
    /// </param>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="id">
    /// Stable capture and replay identity.
    /// </param>
    /// <param name="expected">
    /// Revision reviewed by the editor.
    /// </param>
    /// <param name="reason">
    /// Required explanation for missing or stale data.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// The published report.
    /// </returns>
    Task<ReportEdition> ApproveAsync(Actor actor, ProjectId project, EditionId id, long expected,
        string? reason, CancellationToken token);

    /// <summary>
    /// Withdraws a report for all readers.
    /// </summary>
    /// <param name="actor">
    /// Authorized editor.
    /// </param>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="id">
    /// Stable capture and replay identity.
    /// </param>
    /// <param name="expected">
    /// Revision being withdrawn.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// The retained private copy.
    /// </returns>
    Task<ReportEdition> WithdrawAsync(Actor actor, ProjectId project, EditionId id, long expected,
        CancellationToken token);
}

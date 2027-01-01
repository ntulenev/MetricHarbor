using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Stores isolated report editions and their lifecycle within the caller's transaction.
/// </summary>
public interface IReportStore
{
    /// <summary>
    /// Lists visible report metadata across published dashboard pages.
    /// </summary>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="editor">
    /// Whether private editions are visible.
    /// </param>
    /// <param name="now">
    /// Exclusive retention cutoff.
    /// </param>
    /// <returns>
    /// Authorized edition summaries.
    /// </returns>
    Task<ReportEntry[]> CatalogAsync(ProjectId project, bool editor, DateTime now);

    /// <summary>
    /// Fetches a retained edition.
    /// </summary>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="id">
    /// Stable capture and replay identity.
    /// </param>
    /// <param name="now">
    /// UTC retention cutoff.
    /// </param>
    /// <returns>
    /// The retained snapshot, or null.
    /// </returns>
    Task<ReportEdition?> FindAsync(ProjectId project, EditionId id, DateTime now);

    /// <summary>
    /// Persists a bounded draft and removes expired captures.
    /// </summary>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="edition">
    /// Complete immutable result.
    /// </param>
    /// <returns>
    /// Completion of the write.
    /// </returns>
    Task InsertAsync(ProjectId project, ReportEdition edition);

    /// <summary>
    /// Reads retained summaries for a single page.
    /// </summary>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="dashboard">
    /// Source dashboard.
    /// </param>
    /// <param name="page">
    /// Source page.
    /// </param>
    /// <param name="editor">
    /// Include drafts and withdrawals for editors.
    /// </param>
    /// <param name="currentPublication">
    /// Current source revision from the same authorized snapshot.
    /// </param>
    /// <param name="now">
    /// UTC retention cutoff.
    /// </param>
    /// <returns>
    /// Newest editions first.
    /// </returns>
    Task<ReportSummary[]> ListAsync(ProjectId project, DashboardId dashboard, PageId page,
        bool editor, long currentPublication, DateTime now);

    /// <summary>
    /// Writes the next editorial state for the same report.
    /// </summary>
    /// <param name="project">
    /// Authorized owning project.
    /// </param>
    /// <param name="edition">
    /// Approved or withdrawn result.
    /// </param>
    /// <returns>
    /// Completion of the revision-checked transition.
    /// </returns>
    Task UpdateAsync(ProjectId project, ReportEdition edition);
}

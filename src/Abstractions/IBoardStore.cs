using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists independent immutable dashboard snapshots and their metric dependencies.
/// </summary>
public interface IBoardStore
{
    /// <summary>
    /// Lists published dashboard names for resolving readable workspace links.
    /// </summary>
    /// <param name="project">
    /// Project whose published names are requested.
    /// </param>
    /// <param name="offset">
    /// Number of names to skip in dashboard identifier order.
    /// </param>
    /// <param name="limit">
    /// Maximum number of names to return.
    /// </param>
    /// <returns>
    /// Visible publications without their definitions.
    /// </returns>
    Task<PublishedName[]> NamesAsync(ProjectId project, int offset, int limit);

    /// <summary>
    /// Finds the latest draft for an applied template, including any later edits.
    /// </summary>
    /// <param name="project">
    /// Destination project.
    /// </param>
    /// <param name="template">
    /// Independent template identifier.
    /// </param>
    /// <returns>
    /// Current draft if the operation has already completed.
    /// </returns>
    Task<Dashboard?> AppliedAsync(ProjectId project, TemplateId template);

    /// <summary>
    /// Loads active dashboard snapshots.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="published">
    /// Published.
    /// </param>
    /// <param name="dashboard">
    /// Optional dashboard for targeted published or draft reads.
    /// </param>
    /// <param name="offset">
    /// Number of accessible records to skip in stable display order.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return, or null for an unbounded internal operation.
    /// </param>
    /// <param name="allowed">
    /// When restricted, include only dashboards wholly covered by these datasets.
    /// </param>
    /// <returns>
    /// Published or draft revisions.
    /// </returns>
    Task<Dashboard[]> ListAsync(ProjectId project, bool published, DashboardId? dashboard = null,
        int offset = 0, int? limit = null, IReadOnlyCollection<DatasetId>? allowed = null);

    /// <summary>
    /// Finds the first visible publication containing a specific metric version.
    /// </summary>
    /// <param name="metric">
    /// Definition already authorized for this project.
    /// </param>
    /// <param name="allowed">
    /// Restricted grant scope, or null when all published datasets are visible.
    /// </param>
    /// <returns>
    /// A dashboard identifier or null when no entire publication is visible.
    /// </returns>
    Task<DashboardId?> FindPublicationAsync(MetricDefinition metric, IReadOnlyCollection<DatasetId>? allowed);

    /// <summary>
    /// Writes a snapshot and advances the matching pointers.
    /// </summary>
    /// <param name="state">
    /// Current project state.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task SaveAsync(Dashboard state);

    /// <summary>
    /// Checks whether publication requires explicit audience confirmation.
    /// </summary>
    /// <param name="project">
    /// Project.
    /// </param>
    /// <param name="id">
    /// Dashboard.
    /// </param>
    /// <returns>
    /// True for an adopted dashboard.
    /// </returns>
    Task<bool> AdoptedAsync(ProjectId project, DashboardId id);

    /// <summary>
    /// Links an adopted dashboard revision to the publishing user.
    /// </summary>
    /// <param name="state">
    /// Published revision.
    /// </param>
    /// <param name="publisher">
    /// Human publisher.
    /// </param>
    /// <returns>
    /// A task that completes after the operation.
    /// </returns>
    Task RecordPublisherAsync(Dashboard state, UserId publisher);

    /// <summary>
    /// Checks a distinct set of related dashboard links without loading their designs.
    /// </summary>
    /// <param name="project">
    /// Current project.
    /// </param>
    /// <param name="dashboards">
    /// Related dashboard identities.
    /// </param>
    /// <returns>
    /// True when every target has a publication.
    /// </returns>
    Task<bool> PublishedAsync(ProjectId project, IReadOnlyCollection<DashboardId> dashboards);

    /// <summary>
    /// Returns only live dashboards in the selected set.
    /// </summary>
    /// <param name="project">
    /// Project owner.
    /// </param>
    /// <param name="selection">
    /// Requested dashboard identities.
    /// </param>
    /// <returns>
    /// Active publications ordered by dashboard identity.
    /// </returns>
    Task<Dashboard[]> SelectedAsync(ProjectId project, IEnumerable<DashboardId> selection);
}

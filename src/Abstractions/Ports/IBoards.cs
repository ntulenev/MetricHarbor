using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Authorizes the designer and published dashboard views.
/// </summary>
public interface IBoards
{
    /// <summary>
    /// Lists published dashboard names for resolving readable workspace links.
    /// </summary>
    /// <param name="actor">
    /// Caller whose report permissions apply.
    /// </param>
    /// <param name="project">
    /// Project whose published names are requested.
    /// </param>
    /// <param name="offset">
    /// Number of names to skip in dashboard identifier order.
    /// </param>
    /// <param name="limit">
    /// Maximum number of names to return.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Visible publications without their definitions.
    /// </returns>
    Task<PublishedName[]> NamesAsync(Actor actor, ProjectId project, int offset, int limit,
        CancellationToken token);

    /// <summary>
    /// Evaluates a mapped template or atomically saves a reviewed draft.
    /// </summary>
    /// <param name="actor">
    /// Current editor.
    /// </param>
    /// <param name="project">
    /// Destination project.
    /// </param>
    /// <param name="plan">
    /// Portable layout and explicit destination choices.
    /// </param>
    /// <param name="audience">
    /// Reviewed audience revision when saving, otherwise null for a read-only preview.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Preview readings, a newly saved draft or an earlier application.
    /// </returns>
    Task<TemplateReview> ReviewAsync(Actor actor, ProjectId project, TemplatePlan plan, long? audience,
        CancellationToken token);

    /// <summary>
    /// Exports a current publication for explicit mapping in another project.
    /// </summary>
    /// <param name="actor">
    /// Current editor.
    /// </param>
    /// <param name="project">
    /// Source project.
    /// </param>
    /// <param name="id">
    /// Source dashboard.
    /// </param>
    /// <param name="revision">
    /// Expected publication revision.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Portable field and metric requirements and presentation settings.
    /// </returns>
    Task<DashboardTemplate> ExportAsync(Actor actor, ProjectId project, DashboardId id, long revision,
        CancellationToken token);

    /// <summary>
    /// Separates working copies from reader views.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="draft">
    /// Whether to read unpublished working copies.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="dashboard">
    /// Optional identifier to read only one dashboard.
    /// </param>
    /// <param name="offset">
    /// Number of accessible records to skip in stable display order.
    /// </param>
    /// <param name="limit">
    /// Maximum records to return, or null for an unbounded internal operation.
    /// </param>
    /// <returns>
    /// Authorized dashboards.
    /// </returns>
    Task<Dashboard[]> ListAsync(
        Actor actor, ProjectId project, bool draft, CancellationToken token, DashboardId? dashboard = null,
        int offset = 0, int? limit = null);

    /// <summary>
    /// Creates or saves a draft, or publishes the current revision.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="id">
    /// Resource identity.
    /// </param>
    /// <param name="input">
    /// Validated command.
    /// </param>
    /// <param name="expected">
    /// Version expected by the caller.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="audience">
    /// Project revision acknowledged at publication.
    /// </param>
    /// <returns>
    /// New snapshot.
    /// </returns>
    Task<Dashboard> SaveAsync(Actor actor, ProjectId project, DashboardId? id, Design? input, long expected,
        CancellationToken token, long? audience = null);

    /// <summary>
    /// Reads the published widget and its pinned metric.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dashboard">
    /// Dashboard identity.
    /// </param>
    /// <param name="widget">
    /// Widget identity.
    /// </param>
    /// <param name="query">
    /// Validated query parameters.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="revision">
    /// Optional publication or expected draft revision.
    /// </param>
    /// <param name="preview">
    /// Proposed design for an authorized editor.
    /// </param>
    /// <returns>
    /// Filtered series.
    /// </returns>
    Task<Series> WidgetAsync(Actor actor, ProjectId project, DashboardId dashboard, WidgetId widget,
        MetricQuery query, CancellationToken token, long? revision = null, Design? preview = null);

    /// <summary>
    /// Reads authorized widgets and their pinned metrics under one reporting snapshot.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dashboard">
    /// Dashboard identity.
    /// </param>
    /// <param name="page">
    /// Published page identifier.
    /// </param>
    /// <param name="query">
    /// Validated query parameters.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="revision">
    /// Expected publication revision.
    /// </param>
    /// <param name="start">
    /// Optional first widget for pages wider than the batch limit.
    /// </param>
    /// <param name="count">
    /// Optional maximum number of consecutive widgets in this window, from one to sixteen.
    /// </param>
    /// <param name="preview">
    /// Unpublished layout supplied by an editor with the expected draft revision.
    /// </param>
    /// <returns>
    /// A snapshot of series keyed by widget identity.
    /// </returns>
    Task<ImmutableDictionary<WidgetId, Series>> PageAsync(Actor actor, ProjectId project,
        DashboardId dashboard, PageId page, MetricQuery query, CancellationToken token, long revision,
        int? start = null, int? count = null, Design? preview = null);

    /// <summary>
    /// Lists filter labels for a visitor or an administrator reviewing a proposed publication.
    /// </summary>
    /// <param name="actor">
    /// Visitor or signed-in project administrator.
    /// </param>
    /// <param name="address">
    /// Active external address or project identity for an administrator preview.
    /// </param>
    /// <param name="dashboard">
    /// Approved dashboard.
    /// </param>
    /// <param name="widget">
    /// Published widget identity.
    /// </param>
    /// <param name="field">
    /// Exact linked dimension.
    /// </param>
    /// <param name="revision">
    /// Publication seen by the visitor.
    /// </param>
    /// <param name="query">
    /// Requested calendar period and optional selections.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Distinct labels without readings.
    /// </returns>
    Task<(string Name, string[] Values)> VisitorChoicesAsync(Actor actor, ProjectId address,
        DashboardId dashboard, WidgetId widget, FieldId field, long revision, MetricQuery query,
        CancellationToken token);
}

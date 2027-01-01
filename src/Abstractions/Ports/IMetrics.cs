using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Applies catalog visibility and exposes one calculation engine to every transport.
/// </summary>
public interface IMetrics
{
    /// <summary>
    /// Reads pinned publications together, checking membership within one snapshot.
    /// </summary>
    /// <param name="actor">
    /// Signed-in member.
    /// </param>
    /// <param name="request">
    /// Pinned sources and shared date range.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Authorized totals and daily readings.
    /// </returns>
    Task<PortfolioEntry[]> PortfolioAsync(Actor actor, PortfolioRequest request, CancellationToken token);

    /// <summary>
    /// Previews one published revision's visitor catalog for project approval.
    /// </summary>
    /// <param name="actor">
    /// Authenticated project administrator.
    /// </param>
    /// <param name="project">
    /// Project under review.
    /// </param>
    /// <param name="dashboard">
    /// Publication whose exposed dimensions are being checked.
    /// </param>
    /// <param name="publication">
    /// Revision selected for approval.
    /// </param>
    /// <param name="offset">
    /// Number of definitions to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum definitions to return.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// The visitor-scoped definitions for both chart axes, for public projection only.
    /// </returns>
    Task<MetricDefinition[]> VisitorPreviewAsync(Actor actor, ProjectId project, DashboardId dashboard,
        long publication, int offset, int? limit, CancellationToken token);

    /// <summary>
    /// Searches visible metric versions and resolves their published usage.
    /// </summary>
    /// <param name="actor">
    /// Current caller.
    /// </param>
    /// <param name="project">
    /// Project in the caller’s audience.
    /// </param>
    /// <param name="search">
    /// Literal text to find in visible metadata.
    /// </param>
    /// <param name="offset">
    /// Number of matching definitions to skip.
    /// </param>
    /// <param name="limit">
    /// Maximum number of matches.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// One page of matching metric versions.
    /// </returns>
    Task<MetricMatch[]> DiscoverAsync(Actor actor, ProjectId project, string? search, int offset,
        int? limit, CancellationToken token);

    /// <summary>
    /// Evaluates an unsaved metric using the reporting engine.
    /// </summary>
    /// <param name="actor">
    /// Verified editor.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <param name="input">
    /// Candidate definition.
    /// </param>
    /// <param name="query">
    /// Reporting period.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Result without a published link.
    /// </returns>
    Task<Series> PreviewAsync(Actor actor, ProjectId project, Calculation input, MetricQuery query,
        CancellationToken token);

    /// <summary>
    /// Lists definitions under current access.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="dashboard">
    /// Optional published dashboard whose definitions are needed.
    /// </param>
    /// <param name="offset">
    /// First visible item.
    /// </param>
    /// <param name="limit">
    /// Maximum definitions requested.
    /// </param>
    /// <param name="dataset">
    /// Optional dataset whose dependencies are being inspected within the caller's scope.
    /// </param>
    /// <param name="key">
    /// Optional metric code to resolve before paging.
    /// </param>
    /// <param name="version">
    /// Exact revision for a pinned lookup, or null to include all visible versions.
    /// </param>
    /// <returns>
    /// Visible revisions newest first per key.
    /// </returns>
    Task<(MetricDefinition[] Items, bool CanEdit)> ListAsync(Actor actor, ProjectId project,
        CancellationToken token, DashboardId? dashboard = null, int offset = 0, int? limit = null,
        DatasetId? dataset = null, MetricKey? key = null, int? version = null);

    /// <summary>
    /// Creates or revises a metric without changing older publications.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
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
    /// <returns>
    /// New definition.
    /// </returns>
    Task<MetricDefinition> SaveAsync(Actor actor, ProjectId project, Calculation input, long expected,
        CancellationToken token);

    /// <summary>
    /// Queries the requested visible revision or the newest visible revision.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="key">
    /// Stable code.
    /// </param>
    /// <param name="version">
    /// Version to read.
    /// </param>
    /// <param name="query">
    /// Validated query parameters.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Bucketed series.
    /// </returns>
    Task<Series> QueryAsync(Actor actor, ProjectId project, MetricKey key, int? version, MetricQuery query,
        CancellationToken token);
}

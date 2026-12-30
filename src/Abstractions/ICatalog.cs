using System.Globalization;
using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists metric revisions and executes parameterized database aggregations.
/// </summary>
public interface ICatalog
{
    /// <summary>
    /// Resolves selected local versions for template review.
    /// </summary>
    /// <param name="project">
    /// Destination project.
    /// </param>
    /// <param name="bindings">
    /// Explicit destination versions.
    /// </param>
    /// <returns>
    /// Matching definitions in this project only.
    /// </returns>
    Task<MetricDefinition[]> ResolveAsync(ProjectId project, IEnumerable<MetricBinding> bindings);

    /// <summary>
    /// Finds accessible metrics and publications before applying the page window.
    /// </summary>
    /// <param name="scope">
    /// Verified reporting access.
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
    /// <returns>
    /// One page of metric matches.
    /// </returns>
    Task<MetricMatch[]> DiscoverAsync(ReportScope scope, string search, int offset, int limit);

    /// <summary>
    /// Lists accessible definitions or the published projection.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="published">
    /// Published.
    /// </param>
    /// <param name="dashboard">
    /// Optional dashboard for targeted published reads.
    /// </param>
    /// <param name="offset">
    /// Rows already consumed after permission filtering.
    /// </param>
    /// <param name="limit">
    /// Optional maximum number of definitions.
    /// </param>
    /// <param name="allowed">
    /// Restricted grant scope or all accessible datasets.
    /// </param>
    /// <param name="key">
    /// Optional metric code to resolve before paging.
    /// </param>
    /// <param name="version">
    /// Exact revision for a pinned lookup, or null to include all visible versions.
    /// </param>
    /// <returns>
    /// Versioned catalog.
    /// </returns>
    Task<MetricDefinition[]> ListAsync(ProjectId project, bool published, DashboardId? dashboard = null,
        int offset = 0, int? limit = null, IReadOnlyCollection<DatasetId>? allowed = null,
        MetricKey? key = null, int? version = null);

    /// <summary>
    /// Loads the distinct metric versions needed to validate a dashboard snapshot.
    /// </summary>
    /// <param name="project">
    /// Project that owns these dashboard bindings.
    /// </param>
    /// <param name="widgets">
    /// Widget references from the selected layouts.
    /// </param>
    /// <returns>
    /// Existing pinned definitions. The dashboard rejects unresolved bindings.
    /// </returns>
    Task<MetricDefinition[]> PinnedAsync(ProjectId project, IEnumerable<Widget> widgets);

    /// <summary>
    /// Appends a definition after checking the current version.
    /// </summary>
    /// <param name="metric">
    /// Selected definition.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task SaveAsync(MetricDefinition metric);

    /// <summary>
    /// Groups observations in PostgreSQL using the dataset calendar.
    /// </summary>
    /// <param name="metric">
    /// Selected definition.
    /// </param>
    /// <param name="query">
    /// Validated query parameters.
    /// </param>
    /// <param name="now">
    /// Current instant.
    /// </param>
    /// <returns>
    /// Unrounded result.
    /// </returns>
    Task<Series> QueryAsync(MetricDefinition metric, MetricQuery query, DateTime now);

    /// <summary>
    /// Evaluates a bounded set of authorized widget queries in one reporting snapshot.
    /// </summary>
    /// <param name="readings">
    /// Validated bindings from a single published page, in display order.
    /// </param>
    /// <param name="now">
    /// Shared freshness timestamp.
    /// </param>
    /// <returns>
    /// Series in request order, without dashboard links.
    /// </returns>
    Task<Series[]> ReadPageAsync((MetricDefinition Metric, MetricQuery Query)[] readings, DateTime now);
}

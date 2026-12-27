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
    /// <returns>
    /// Versioned catalog.
    /// </returns>
    Task<MetricDefinition[]> ListAsync(ProjectId project, bool published, DashboardId? dashboard = null);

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
}

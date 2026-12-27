using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Applies catalog visibility and exposes one calculation engine to every transport.
/// </summary>
public interface IMetrics
{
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
    /// <returns>
    /// Visible revisions newest first per key.
    /// </returns>
    Task<(MetricDefinition[] Items, bool CanEdit)> ListAsync(Actor actor, ProjectId project, CancellationToken token);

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
    Task<MetricDefinition> SaveAsync(Actor actor, ProjectId project, Calculation input, long expected, CancellationToken token);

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
    Task<Series> QueryAsync(Actor actor, ProjectId project, MetricKey key, int? version, MetricQuery query, CancellationToken token);
}

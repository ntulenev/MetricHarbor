using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Coordinates a single atomic operation.
/// </summary>
public interface IWork
{
    /// <summary>
    /// Runs a use case and commits only on success.
    /// </summary>
    /// <param name="action">
    /// Unit of work.
    /// </param>
    /// <param name="global">
    /// Whether to serialize account administration.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <param name="snapshot">
    /// Use one consistent read snapshot without holding a project row lock.
    /// </param>
    /// <returns>
    /// Committed result.
    /// </returns>
    Task<T> RunAsync<T>(Func<Task<T>> action, bool global, CancellationToken token,
        bool snapshot = false);
}

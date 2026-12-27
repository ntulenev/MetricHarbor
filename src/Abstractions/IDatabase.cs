using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Controls deployment and schema health independently of web traffic.
/// </summary>
public interface IDatabase
{
    /// <summary>
    /// Applies pending scripts in order under an exclusive lock.
    /// </summary>
    /// <param name="token">
    /// Shutdown signal.
    /// </param>
    /// <returns>
    /// Completion after commit.
    /// </returns>
    Task MigrateAsync(CancellationToken token);
    /// <summary>
    /// Compares database and application versions.
    /// </summary>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Whether the schema matches.
    /// </returns>
    Task<bool> ReadyAsync(CancellationToken token);
}

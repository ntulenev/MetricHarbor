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

    /// <summary>
    /// Opens a pooled connection for one operation.
    /// </summary>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Connection owned by the caller.
    /// </returns>
    Task<System.Data.Common.DbConnection> OpenAsync(CancellationToken token);
}

using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Connection settings for a single application pool.
/// </summary>
public sealed class DatabaseOptions
{
    /// <summary>
    /// PostgreSQL connection for this process and role.
    /// </summary>
    public string Connection { get; init; } = "";

    /// <summary>
    /// Reuse bounded unfiltered series when their source generation has not changed.
    /// </summary>
    public bool CacheSeries { get; init; } = true;

    /// <summary>
    /// Per-command maintenance budget in seconds, independent of interactive query timeouts.
    /// </summary>
    public int MigrationTimeoutSeconds { get; init; } = DEFAULT_MIGRATION_SECONDS;

    private const int DEFAULT_MIGRATION_SECONDS = 600;
}

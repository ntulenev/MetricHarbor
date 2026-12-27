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
}

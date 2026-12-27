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
}

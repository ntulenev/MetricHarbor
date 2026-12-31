using MetricHarbor.Abstractions;

using Npgsql;

namespace MetricHarbor.Persistence;

/// <summary>
/// Parameterized PostgreSQL commands tied to the active transaction.
/// </summary>
public interface ISql
{
    /// <summary>
    /// Bounded source of the active transaction for project lock measurements.
    /// </summary>
    Workload Category
    {
        get;
    }

    /// <summary>
    /// Whether this transaction already guarantees a single consistent reporting snapshot.
    /// </summary>
    bool Snapshot
    {
        get;
    }

    /// <summary>
    /// Executes a mutation.
    /// </summary>
    /// <param name="sql">
    /// Fixed SQL.
    /// </param>
    /// <param name="values">
    /// Parameters in positional order.
    /// </param>
    /// <returns>
    /// Affected rows.
    /// </returns>
    Task<int> ExecuteAsync(string sql, params object?[] values);
    /// <summary>
    /// Materializes a typed projection.
    /// </summary>
    /// <param name="sql">
    /// Fixed SQL.
    /// </param>
    /// <param name="read">
    /// Row mapping.
    /// </param>
    /// <param name="values">
    /// Parameters in positional order.
    /// </param>
    /// <returns>
    /// Matching records.
    /// </returns>
    Task<T[]> QueryAsync<T>(string sql, Func<NpgsqlDataReader, T> read, params object?[] values);
}

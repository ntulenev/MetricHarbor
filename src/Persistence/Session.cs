using MetricHarbor.Abstractions;
using MetricHarbor.Models;

using Npgsql;

namespace MetricHarbor.Persistence;

/// <summary>
/// Keeps one pooled connection per operation and rolls back on cancellation or failure.
/// </summary>
public sealed class Session : ISql, IWork
{
    /// <summary>
    /// Supplies the shared pool.
    /// </summary>
    /// <param name="database">
    /// Connection factory.
    /// </param>
    public Session(IDatabase database)
    {
        _database = database;
    }

    /// <inheritdoc/>
    public async Task<T> RunAsync<T>(Func<Task<T>> action, bool global, CancellationToken token)
    {
        await using var db = await _database.OpenAsync(token);
        await using var tx = await db.BeginTransactionAsync(token);
        _connection = (NpgsqlConnection)db;
        _token = token;
        try
        {
            await ExecuteAsync(global ? "select pg_advisory_xact_lock(790433)" : "select pg_advisory_xact_lock_shared(790433)");
            var result = await action();
            token.ThrowIfCancellationRequested();
            await tx.CommitAsync(token);
            return result;
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new Rejection("duplicate_key");
        }
        finally { _connection = null; }
    }

    /// <inheritdoc/>
    public async Task<int> ExecuteAsync(string sql, params object?[] values)
    {
        await using var cmd = Command(sql, values);
        return await cmd.ExecuteNonQueryAsync(_token);
    }

    /// <inheritdoc/>
    public async Task<T[]> QueryAsync<T>(string sql, Func<NpgsqlDataReader, T> read, params object?[] values)
    {
        await using var cmd = Command(sql, values);
        await using var reader = await cmd.ExecuteReaderAsync(_token);
        var result = new List<T>();
        while (await reader.ReadAsync(_token))
            result.Add(read(reader));
        return result.ToArray();
    }

    private NpgsqlCommand Command(string sql, object?[] values)
    {
        var cmd = new NpgsqlCommand(sql, _connection ?? throw new InvalidOperationException("No transaction."));
        foreach (var value in values)
            cmd.Parameters.Add(new NpgsqlParameter { Value = value ?? DBNull.Value });
        return cmd;
    }
    private readonly IDatabase _database;
    private NpgsqlConnection? _connection;
    private CancellationToken _token;
}

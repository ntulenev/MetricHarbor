using System.Diagnostics;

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
    public Task<T> RunAsync<T>(Func<Task<T>> action, bool global, CancellationToken token,
        bool snapshot = false) => RunAsync(Workload.General, action, global, token, snapshot);

    /// <inheritdoc/>
    public async Task<T> RunAsync<T>(Workload workload, Func<Task<T>> action, bool global,
        CancellationToken token, bool snapshot = false)
    {
        var waiting = Stopwatch.GetTimestamp();
        System.Data.Common.DbConnection connection;
        try
        {
            connection = await _database.OpenAsync(token);
        }
        catch
        {
            Operations.RecordWork(Operations.Acquisition, workload, Stopwatch.GetElapsedTime(waiting));
            throw;
        }
        await using var db = connection;
        var elapsed = Stopwatch.GetElapsedTime(waiting);
        Operations.RecordDuration(Operations.Pool, elapsed.TotalMilliseconds);
        Operations.RecordWork(Operations.Acquisition, workload, elapsed);
        var isolation = snapshot ? System.Data.IsolationLevel.RepeatableRead :
            System.Data.IsolationLevel.ReadCommitted;
        var started = Stopwatch.GetTimestamp();
        try
        {
            await using var tx = await db.BeginTransactionAsync(isolation, token);
            Category = workload;
            Snapshot = snapshot;
            _connection = (NpgsqlConnection)db;
            _token = token;
            var begin = Stopwatch.GetTimestamp();
            await ExecuteAsync(global ? "select pg_advisory_xact_lock(790433)" :
                "select pg_advisory_xact_lock_shared(790433)");
            Operations.RecordDuration(Operations.Locks, Stopwatch.GetElapsedTime(begin).TotalMilliseconds);
            var result = await action();
            token.ThrowIfCancellationRequested();
            await tx.CommitAsync(token);
            return result;
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new Rejection("duplicate_key");
        }
        catch (PostgresException e) when (snapshot && e.SqlState == PostgresErrorCodes.SerializationFailure)
        {
            throw new Rejection("stale_revision");
        }
        finally
        {
            _connection = null;
            Snapshot = false;
            Category = Workload.General;
            Operations.RecordWork(Operations.Transaction, workload, Stopwatch.GetElapsedTime(started));
        }
    }

    /// <inheritdoc/>
    public Workload Category
    {
        get; private set;
    }

    /// <inheritdoc/>
    public async Task<int> ExecuteAsync(string sql, params object?[] values)
    {
        var start = Stopwatch.GetTimestamp();
        await using var cmd = Command(sql, values);
        var count = await cmd.ExecuteNonQueryAsync(_token);
        Operations.RecordDuration(Operations.Database, Stopwatch.GetElapsedTime(start).TotalMilliseconds);
        return count;
    }

    /// <inheritdoc/>
    public async Task<T[]> QueryAsync<T>(string sql, Func<NpgsqlDataReader, T> read, params object?[] values)
    {
        var start = Stopwatch.GetTimestamp();
        await using var cmd = Command(sql, values);
        await using var reader = await cmd.ExecuteReaderAsync(_token);
        var result = new List<T>();
        while (await reader.ReadAsync(_token))
            result.Add(read(reader));
        Operations.RecordDuration(Operations.Database, Stopwatch.GetElapsedTime(start).TotalMilliseconds);
        return result.ToArray();
    }

    private NpgsqlCommand Command(string sql, object?[] values)
    {
        Operations.CountCommand();
        var cmd = new NpgsqlCommand(sql, _connection ??
            throw new InvalidOperationException("No transaction."));
        foreach (var value in values)
            cmd.Parameters.Add(new NpgsqlParameter { Value = value ?? DBNull.Value });
        return cmd;
    }
    /// <inheritdoc/>
    public bool Snapshot
    {
        get;
        private set;
    }

    private readonly IDatabase _database;
    private NpgsqlConnection? _connection;
    private CancellationToken _token;
}

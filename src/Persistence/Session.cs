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
            // Snapshot reads send the lock and the first query together, in that order.
            // Account administration and ordinary writes still coordinate before entering the use case.
            _awaitingSnapshot = snapshot && !global;
            if (!_awaitingSnapshot)
                await CoordinateAsync(global);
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
            _awaitingSnapshot = false;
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
        if (_awaitingSnapshot)
            await CoordinateAsync(false);
        return await ExecuteCommandAsync(sql, values);
    }

    private async Task CoordinateAsync(bool global)
    {
        var begin = Stopwatch.GetTimestamp();
        await ExecuteCommandAsync(global ? EXCLUSIVE_LOCK : SHARED_LOCK, []);
        _awaitingSnapshot = false;
        Operations.RecordDuration(Operations.Locks, Stopwatch.GetElapsedTime(begin).TotalMilliseconds);
    }

    private async Task<int> ExecuteCommandAsync(string sql, object?[] values)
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
        if (_awaitingSnapshot)
            return await FirstSnapshotQueryAsync(sql, read, values);
        var start = Stopwatch.GetTimestamp();
        await using var cmd = Command(sql, values);
        await using var reader = await cmd.ExecuteReaderAsync(_token);
        return await MaterializeAsync(reader, read, start);
    }

    private async Task<T[]> FirstSnapshotQueryAsync<T>(string sql, Func<NpgsqlDataReader, T> read,
        object?[] values)
    {
        await using var batch = new NpgsqlBatch(_connection);
        batch.BatchCommands.Add(new NpgsqlBatchCommand(SHARED_LOCK));
        var query = new NpgsqlBatchCommand(sql);
        Bind(query.Parameters, values);
        batch.BatchCommands.Add(query);
        Operations.CountCommand();
        Operations.CountCommand();
        var start = Stopwatch.GetTimestamp();
        await using var reader = await batch.ExecuteReaderAsync(_token);
        if (!await reader.ReadAsync(_token))
            throw new InvalidOperationException("Missing snapshot coordination result.");
        _awaitingSnapshot = false;
        var acquired = Stopwatch.GetTimestamp();
        var elapsed = Stopwatch.GetElapsedTime(start, acquired).TotalMilliseconds;
        Operations.RecordDuration(Operations.Locks, elapsed);
        Operations.RecordDuration(Operations.Database, elapsed);
        if (!await reader.NextResultAsync(_token))
            throw new InvalidOperationException("Missing snapshot query result.");
        return await MaterializeAsync(reader, read, acquired);
    }

    private async Task<T[]> MaterializeAsync<T>(NpgsqlDataReader reader, Func<NpgsqlDataReader, T> read,
        long start)
    {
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
        Bind(cmd.Parameters, values);
        return cmd;
    }

    private static void Bind(NpgsqlParameterCollection parameters, object?[] values)
    {
        foreach (var value in values)
            parameters.Add(new NpgsqlParameter { Value = value ?? DBNull.Value });
    }
    /// <inheritdoc/>
    public bool Snapshot
    {
        get;
        private set;
    }

    private const string SHARED_LOCK = "select pg_advisory_xact_lock_shared(790433)";
    private const string EXCLUSIVE_LOCK = "select pg_advisory_xact_lock(790433)";
    private readonly IDatabase _database;
    private bool _awaitingSnapshot;
    private NpgsqlConnection? _connection;
    private CancellationToken _token;
}

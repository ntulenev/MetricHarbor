using MetricHarbor.Abstractions;
using MetricHarbor.Models;

using Microsoft.Extensions.Options;

using Npgsql;

namespace MetricHarbor.Persistence;

/// <summary>
/// Owns a host-wide PostgreSQL pool and runs numbered migrations.
/// </summary>
public sealed class Database : IDatabase, IAsyncDisposable
{
    /// <summary>
    /// Checks connection syntax before creating the shared data source.
    /// </summary>
    /// <param name="options">
    /// Typed configuration supplied by the host.
    /// </param>
    /// <returns>
    /// Whether the connection string specifies a host and a usable pool configuration.
    /// </returns>
    public static bool IsConfigured(DatabaseOptions options)
    {
        try
        {
            if (options.MigrationTimeoutSeconds is <= 0 or > MAX_MIGRATION_SECONDS ||
                string.IsNullOrWhiteSpace(options.Connection))
                return false;
            var settings = ConnectionSettings(options);
            return !string.IsNullOrWhiteSpace(settings.Host) && (!settings.Pooling ||
                settings.MaxPoolSize > 0 && settings.MinPoolSize <= settings.MaxPoolSize);
        }
        catch (Exception error) when (error is ArgumentException or FormatException or OverflowException)
        {
            return false;
        }
    }

    /// <summary>
    /// Configures the pool without opening a connection.
    /// </summary>
    /// <param name="options">
    /// Validated connection settings.
    /// </param>
    public Database(IOptions<DatabaseOptions> options)
    {
        Source = NpgsqlDataSource.Create(ConnectionSettings(options.Value).ConnectionString);
        _migrationSeconds = options.Value.MigrationTimeoutSeconds;
    }

    private static NpgsqlConnectionStringBuilder ConnectionSettings(DatabaseOptions options)
    {
        var settings = new NpgsqlConnectionStringBuilder(options.Connection);
        // Npgsql normalizes aliases to this key. ContainsKey also matches unspecified options.
        if (settings.Pooling && !settings.ShouldSerialize(MAXIMUM_POOL_SIZE))
            settings.MaxPoolSize = Math.Clamp(settings.MinPoolSize, DEFAULT_POOL_LIMIT,
                settings.MaxPoolSize);
        return settings;
    }

    /// <summary>
    /// Pool shared by all requests in this host.
    /// </summary>
    internal NpgsqlDataSource Source
    {
        get;
    }

    /// <inheritdoc/>
    public async Task MigrateAsync(CancellationToken token)
    {
        await using var connection = await Source.OpenConnectionAsync(token);
        await using var transaction = await connection.BeginTransactionAsync(token);
        async Task RunAsync(string sql)
        {
            await using var command = new NpgsqlCommand(sql, connection, transaction);
            command.CommandTimeout = _migrationSeconds;
            await command.ExecuteNonQueryAsync(token);
        }
        await RunAsync($"select pg_advisory_xact_lock({MIGRATION_LOCK});create table if not exists " +
            "schema_history(version int primary key)");
        await using var check = new NpgsqlCommand("select case when coalesce(min(version),1)=1 and " +
            "count(*)=coalesce(max(version),0)             then count(*)::int else -1 " +
            "end from schema_history", connection, transaction);
        check.CommandTimeout = _migrationSeconds;
        var current = (int)(await check.ExecuteScalarAsync(token))!;
        if (current < 0)
            throw new InvalidOperationException("Migration history is incomplete.");
        if (current > _scripts.Length)
            throw new InvalidOperationException("Database is newer than the application.");
        foreach (var name in _scripts.Skip(current))
        {
            await using var stream = typeof(Database).Assembly.GetManifestResourceStream(name)!;
            using var reader = new StreamReader(stream);
            await RunAsync(await reader.ReadToEndAsync(token));
            await RunAsync($"insert into schema_history values ({++current})");
        }
        await transaction.CommitAsync(token);
    }

    /// <inheritdoc/>
    public async Task<bool> ReadyAsync(CancellationToken token)
    {
        await using var cmd = Source.CreateCommand(
            "select max(version) from schema_history having min(version)=1 and " + "count(*)=max(version)");
        try
        {
            return await cmd.ExecuteScalarAsync(token) is int v && v == _scripts.Length;
        }
        catch (NpgsqlException) { return false; }
    }

    /// <inheritdoc/>
    public async Task<System.Data.Common.DbConnection> OpenAsync(CancellationToken token) =>
        await Source.OpenConnectionAsync(token);

    /// <inheritdoc/>
    public ValueTask DisposeAsync() => Source.DisposeAsync();

    private const string MAXIMUM_POOL_SIZE = "Maximum Pool Size";
    private const int DEFAULT_POOL_LIMIT = 32;
    private const int MAX_MIGRATION_SECONDS = 86_400;
    private const int MIGRATION_LOCK = 790432;
    private readonly int _migrationSeconds;
    private static readonly string[] _scripts = typeof(Database).Assembly.GetManifestResourceNames()
        .Where(n => n.EndsWith(".sql", StringComparison.Ordinal)).Order(StringComparer.Ordinal).ToArray();
}

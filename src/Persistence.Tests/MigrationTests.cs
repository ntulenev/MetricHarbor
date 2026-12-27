using MetricHarbor.Models;
using MetricHarbor.Persistence;

using Microsoft.Extensions.Options;

using Testcontainers.PostgreSql;

namespace MetricHarbor.Persistence.Tests;

public sealed class MigrationTests
{
    [Fact]
    public async Task ConcurrentMigrationIsRepeatableAsync()
    {
        await using var container = new PostgreSqlBuilder("postgres:17-alpine").Build();
        await container.StartAsync();
        await using var database = new Database(Options.Create(new DatabaseOptions { Connection = container.GetConnectionString() }));
        Assert.False(await database.ReadyAsync(default));
        await Task.WhenAll(database.MigrateAsync(default), database.MigrateAsync(default));
        Assert.True(await database.ReadyAsync(default));
    }
}

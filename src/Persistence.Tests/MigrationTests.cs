using MetricHarbor.Models;
using MetricHarbor.Persistence;

using Microsoft.Extensions.Options;

using Testcontainers.PostgreSql;

namespace MetricHarbor.Persistence.Tests;

public sealed class MigrationTests
{
    [Theory]
    [InlineData(0, false)]
    [InlineData(1, true)]
    [InlineData(600, true)]
    [InlineData(86401, false)]
    public void LimitMigrationBudget(int seconds, bool valid)
    {
        Assert.Equal(valid, Database.IsConfigured(new DatabaseOptions
        {
            Connection = "Host=localhost",
            MigrationTimeoutSeconds = seconds
        }));
    }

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

using MetricHarbor.Models;
using MetricHarbor.Persistence;

using Microsoft.Extensions.Options;

using Testcontainers.PostgreSql;

namespace MetricHarbor.Persistence.Tests;

public sealed class MigrationTests
{
    private static async Task VerifyDeliveryLeaseAsync(Session session)
    {
        var deliveries = new AlertSubscriptions(session);
        var events = new AlertStore(session);
        var project = new ProjectId(Guid.NewGuid());
        var metric = new MetricId(Guid.NewGuid());
        var policy = new AlertSubscription(true, true, 21, 6);
        var channel = new AlertChannel("response", "email", policy, 2);
        var now = new DateTime(2028, 2, 29, 12, 0, 0, DateTimeKind.Utc);
        await session.RunAsync(async () =>
        {
            await session.ExecuteAsync(
                "insert into projects(project_id,slug,name,archived,revision) values($1,'sample','Sample',false,1)",
                project.Value);
            await session.ExecuteAsync("insert into metrics values($1,$2,'visits',1)", project.Value, metric.Value);
            await session.ExecuteAsync(
                "insert into metric_versions(project_id,metric_id,version,definition) values($1,$2,1,'{}')",
                project.Value, metric.Value);
            await deliveries.SaveAsync(project, channel);
            Assert.Equal(channel, await deliveries.ReadAsync(project, "response", "email"));
            var rule = new AlertRule("above", 2, "critical", true);
            var watch = new AlertWatch(metric, new MetricKey("visits"), 1, "Visits", "items", rule, 2)
                .Observe(new AlertReading(DateOnly.FromDateTime(now), 3, null, true, 1));
            await events.SaveAsync(project, watch, new(now, "raised", null, null, watch), now);
            await events.SaveAsync(project, watch, new(now, "comment", null, "Private", watch), now);
            await events.SaveAsync(project, watch, new(now, "recovered", null, null, watch), now);
            Assert.Null(await deliveries.LeaseAsync(project, channel, now.AddHours(10)));
            var first = await deliveries.LeaseAsync(project, channel, now);
            Assert.NotNull(first);
            Assert.Equal(2, first.Notices.Length);
            Assert.Null(await deliveries.LeaseAsync(project, channel, now));
            var retry = await deliveries.LeaseAsync(project, channel, now.AddMinutes(6));
            Assert.NotNull(retry);
            Assert.Equal(first.Notices.ToArray(), retry.Notices.ToArray());
            await deliveries.CompleteAsync(first, now);
            Assert.True((await deliveries.ReadAsync(project, "response", "email")).Retrying);
            await deliveries.CompleteAsync(retry, now);
            Assert.Null(await deliveries.LeaseAsync(project, channel, now.AddHours(1)));
            await events.SaveAsync(project, watch, new(now, "raised", null, null, watch), now);
            var pending = await deliveries.LeaseAsync(project, channel, now);
            Assert.NotNull(pending);
            var disabled = channel with { Revision = 3, Subscription = policy with { Enabled = false } };
            await deliveries.SaveAsync(project, disabled);
            await deliveries.CompleteAsync(pending, now.AddHours(1));
            Assert.Null(await deliveries.LeaseAsync(project, channel, now.AddHours(2)));
            var resumed = channel with { Revision = 4 };
            await deliveries.SaveAsync(project, resumed);
            Assert.Null(await deliveries.LeaseAsync(project, resumed, now.AddHours(2)));
            return true;
        }, false, default);
    }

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
        await VerifyDeliveryLeaseAsync(new Session(database));
    }
}

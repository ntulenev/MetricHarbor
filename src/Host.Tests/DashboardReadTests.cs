using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

using Testcontainers.PostgreSql;

namespace MetricHarbor.Host.Tests;

public sealed class DashboardReadTests
{
    [Fact]
    public async Task MemberReadsHonorCommittedAccessWhileAWriterHoldsTheProjectAsync()
    {
        await using var container = new PostgreSqlBuilder("postgres:17-alpine").Build();
        await container.StartAsync();
        const string ISSUER = "https://identity.example.invalid";
        await using var app = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Identity:Issuer", ISSUER);
            builder.UseSetting("Identity:Origin", "https://portal.example.invalid");
            builder.UseSetting("Identity:Owner", "owner");
            builder.UseSetting("Database:Connection", container.GetConnectionString());
        });
        await app.Services.GetRequiredService<IDatabase>().MigrateAsync(default);
        using var writer = app.Services.CreateScope();
        using var reader = app.Services.CreateScope();
        var registry = writer.ServiceProvider.GetRequiredService<IRegistry>();
        var work = writer.ServiceProvider.GetRequiredService<IWork>();
        var alerts = reader.ServiceProvider.GetRequiredService<IAlerts>();
        var views = reader.ServiceProvider.GetRequiredService<ILiveViews>();
        var actor = new Actor(ISSUER, "reader", "Reader");
        var board = new DashboardId(Guid.NewGuid());
        var (project, member) = await work.RunAsync(async () =>
        {
            var admin = await registry.IdentifyAsync(new(ISSUER, "owner", "Owner"), true);
            var viewer = await registry.IdentifyAsync(actor, false);
            var state = Project.Create(new("sample"), "Sample", admin.Id);
            await registry.SaveAsync(state);
            await registry.SaveAsync(state.Assign(viewer.Id, "viewer", state.Revision));
            return (state.Id, viewer.Id);
        }, false, default);

        await work.RunAsync(async () =>
        {
            var current = await registry.LoadAsync(project, true);
            await registry.SaveAsync(current.Assign(member, null, current.Revision));
            // These requests must finish before the writer can commit the revocation.
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
            Assert.Empty(await alerts.MarkersAsync(actor, project, board, timeout.Token));
            Assert.Empty(await views.FavoritesAsync(actor, project, timeout.Token));
            return true;
        }, false, default);

        var denied = await Assert.ThrowsAsync<Rejection>(() =>
            alerts.MarkersAsync(actor, project, board, default));
        Assert.Equal("not_found", denied.Code);
        denied = await Assert.ThrowsAsync<Rejection>(() => views.FavoritesAsync(actor, project, default));
        Assert.Equal("not_found", denied.Code);
    }
}

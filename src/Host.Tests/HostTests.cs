using System.Net;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace MetricHarbor.Host.Tests;

public sealed class HostTests
{
    [Fact]
    public async Task HostValidatesScopesAndRejectsAnonymousTrafficAsync()
    {
        await using var app = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseSetting("Identity:Issuer", "https://identity.example.invalid");
            b.UseSetting("Identity:Origin", "https://portal.example.invalid");
            b.UseSetting("Identity:Owner", "owner");
            b.UseSetting("Database:Connection", "Host=127.0.0.1;Port=1;Username=unused");
        });
        using var client = app.CreateClient();
        using var scope = app.Services.CreateScope();
        foreach (var type in typeof(IDataService).Assembly.GetTypes().Where(t => t.Namespace == typeof(IDataService).Namespace && t.IsInterface))
        {
            Assert.NotNull(scope.ServiceProvider.GetRequiredService(type));
        }
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/projects")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/mcp/client", null)).StatusCode);
        var contract = await client.GetStringAsync("/openapi/v1.json");
        Assert.Contains("/datasets/", contract);
        Assert.Contains("/publish", contract);
    }
}

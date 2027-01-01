using System.Net;
using System.Text.Json;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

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

    [Theory]
    [InlineData(null, "")]
    [InlineData("  ", "")]
    [InlineData("  My Company  ", "My Company")]
    [InlineData("Coast & Cove <West>", "Coast & Cove <West>")]
    public async Task PublicVersionExposesOnlyTheTagAndCompanyNameAsync(string? name, string expected)
    {
        await using var app = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseSetting("Identity:Issuer", "https://identity.example.invalid");
            b.UseSetting("Identity:Origin", "https://portal.example.invalid");
            b.UseSetting("Identity:Owner", "owner");
            b.UseSetting("Database:Connection", "Host=127.0.0.1;Port=1;Username=unused");
            if (name != null)
                b.UseSetting("Branding:CompanyName", name);
        });
        using var client = app.CreateClient();
        using var document = JsonDocument.Parse(await client.GetStringAsync("/version"));
        var metadata = document.RootElement;
        Assert.Equal(expected, metadata.GetProperty("companyName").GetString());
        Assert.StartsWith("v", metadata.GetProperty("tag").GetString());
        Assert.Equal(2, metadata.EnumerateObject().Count());
    }

    [Theory]
    [InlineData("Branding:CompanyName", "Invalid\nCompany")]
    [InlineData("Database:Connection", "Invalid key=value")]
    [InlineData("Identity:Owner", "")]
    [InlineData("Identity:Issuer", "invalid")]
    [InlineData("Identity:Origin", "https://portal.example.invalid/path")]
    public async Task InvalidSettingsPreventStartupAsync(string key, string value)
    {
        var settings = new Dictionary<string, string>
        {
            ["Identity:Issuer"] = "https://identity.example.invalid",
            ["Identity:Origin"] = "https://portal.example.invalid",
            ["Identity:Owner"] = "owner",
            ["Database:Connection"] = "Host=localhost",
            ["urls"] = "http://127.0.0.1:0"
        };
        settings[key] = value;
        var arguments = settings.Select(pair => $"--{pair.Key}={pair.Value}").ToArray();
        // Await the real startup task so a test-server wrapper cannot obscure validation failures.
        var error = await Assert.ThrowsAsync<OptionsValidationException>(() =>
            Program.Main(arguments).WaitAsync(TimeSpan.FromSeconds(30)));
        Assert.Equal(key.Split(':')[0] + "Options", error.OptionsType.Name);
    }
}

using Microsoft.Extensions.Options;

using Npgsql;

namespace MetricHarbor.Persistence.Tests;

public sealed class PoolTests
{
    [Theory]
    [InlineData("", 0, 32)]
    [InlineData("Minimum Pool Size=3", 3, 32)]
    [InlineData("MinPoolSize=42", 42, 42)]
    [InlineData("MaxPoolSize=7", 0, 7)]
    [InlineData("Maximum Pool Size=90", 0, 90)]
    [InlineData("maxpoolsize=100", 0, 100)]
    [InlineData("Minimum Pool Size=48;Maximum Pool Size=120", 48, 120)]
    public async Task PoolUsesBoundedDefaultAndRespectsExplicitLimitsAsync(string limits, int min, int max)
    {
        var options = new DatabaseOptions { Connection = $"Host=localhost;Timeout=9;{limits}" };
        Assert.True(Database.IsConfigured(options));
        await using var database = new Database(Options.Create(options));
        var settings = new NpgsqlConnectionStringBuilder(database.Source.ConnectionString);
        Assert.True(settings.Pooling);
        Assert.Equal(min, settings.MinPoolSize);
        Assert.Equal(max, settings.MaxPoolSize);
        Assert.Equal(9, settings.Timeout);
    }

    [Fact]
    public async Task PoolCanBeDisabledAsync()
    {
        var options = new DatabaseOptions { Connection = "Host=localhost;Pooling=false" };
        Assert.True(Database.IsConfigured(options));
        await using var database = new Database(Options.Create(options));
        var settings = new NpgsqlConnectionStringBuilder(database.Source.ConnectionString);
        Assert.False(settings.Pooling);
        Assert.False(settings.ShouldSerialize("Maximum Pool Size"));
    }

    [Theory]
    [InlineData("MaxPoolSize=0")]
    [InlineData("MinPoolSize=8;MaxPoolSize=7")]
    [InlineData("Maximum Pool Size=invalid")]
    [InlineData("Minimum Pool Size=-1")]
    [InlineData("MinPoolSize=101")]
    public void InvalidPoolSettingsFailAtStartup(string limits)
    {
        Assert.False(Database.IsConfigured(new DatabaseOptions { Connection = $"Host=localhost;{limits}" }));
    }
}

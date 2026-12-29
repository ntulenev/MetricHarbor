using System.Collections.Immutable;
using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class GoalTests
{
    [Fact]
    public void DurationBoundSurvivesPersistenceAndUsesUnroundedReadings()
    {
        var goal = new MetricGoal("atMost", "4.00");
        var copy = JsonSerializer.Deserialize<MetricGoal>(JsonSerializer.Serialize(goal))!;
        Assert.True(copy.Meets(4m));
        Assert.False(copy.Meets(4.000000000001m));
        Assert.Null(copy.Meets(null));
        Assert.True(new MetricGoal("atLeast", "0").Meets(0m));
        Assert.False(new MetricGoal("atLeast", "9007199254740993").Meets(9007199254740992m));
    }

    [Theory]
    [InlineData("over", "1")]
    [InlineData("atLeast", "1,2")]
    [InlineData("atMost", "")]
    [InlineData("atLeast", "0.00000000000000000000000000001")]
    [InlineData("atLeast", "NaN")]
    public void InvalidThresholdDoesNotBecomeAZero(string direction, string target)
    {
        Assert.Equal("invalid_goal", Assert.Throws<Rejection>(() => new MetricGoal(direction, target)).Code);
    }

    [Fact]
    public void AnOptedInTileRequiresATargetOnItsPinnedVersion()
    {
        var schema = Dataset.Define(new(Guid.NewGuid()), new("runs"), "Runs", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("hours"), "Hours", "number", true, false, [])]);
        var metric = new MetricDefinition(new(Guid.NewGuid()), new("duration"), "Duration", "", "Editor",
            schema, new("hours"), "avg", "hours", 2, [], 1, null);
        var widget = new Widget(new(Guid.NewGuid()), "kpi", "Duration", metric.Id, 1, new(0, 0, 4, 3), "total");
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty);
        Assert.Equal(query.From, widget.Bind(metric, query).From);
        Assert.Throws<Rejection>(() => (widget with { ShowGoal = true }).Bind(metric, query));
    }
}

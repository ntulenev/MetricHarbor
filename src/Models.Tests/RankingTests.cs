using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class RankingTests
{
    [Fact]
    public void OnlyGroupedTablesAcceptRankedRows()
    {
        var widget = new Widget(new(Guid.NewGuid()), "table", "Events", new(Guid.NewGuid()), 1,
            new(0, 0, 6, 6), "total", new("service"));
        var ranking = new TableRanking("changeDesc", 5);
        ranking.Validate(widget);
        Assert.Throws<Rejection>(() => ranking.Validate(widget with { GroupBy = null }));
        Assert.Throws<Rejection>(() => ranking.Validate(widget with { Interval = "week" }));
        Assert.Throws<Rejection>(() => ranking.Validate(widget with { Type = "bar" }));
        Assert.Throws<Rejection>(() => (ranking with { Limit = 0 }).Validate(widget));
        Assert.Throws<Rejection>(() => (ranking with { Limit = 101 }).Validate(widget));
        Assert.Throws<Rejection>(() => (ranking with { Sort = "arbitrary" }).Validate(widget));
    }

    [Fact]
    public void ThePriorReadUsesTheSameGroupAndLeavesTheCachedSeriesUntouched()
    {
        var current = new Series(new("events"), 1, "%", 2, new(2028, 3, 1), new(2028, 4, 1),
            "UTC", "total", ImmutableDictionary<string, string>.Empty,
            [new(null, "", 3), new(null, null, 2), new(null, "New", 4)], null, false, null);
        var prior = current with
        {
            From = new(2028, 2, 1),
            To = current.From,
            Points = [new(null, null, 1), new(null, "", 9)]
        };
        var result = PeriodComparison.ByGroup(current, prior);
        Assert.Equal("-6", result.Points[0].Previous!.Change);
        Assert.Equal("1", result.Points[1].Previous!.Change);
        Assert.True(result.Points[1].Previous!.PercentagePoints);
        Assert.Null(result.Points[2].Previous!.Change);
        Assert.Null(current.Points[0].Previous);
    }
}

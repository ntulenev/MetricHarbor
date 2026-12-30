using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class AdvancedChartTests
{
    [Fact]
    public void StacksRequireAdditiveGroupedReadingsWithTime()
    {
        var metric = Definition("sum");
        var tile = Tile();
        var board = Build(metric, tile);
        Assert.Equal("stackedBar", board.Widgets.Single().Type);
        Build(Definition("countRows"), tile);
        Assert.Throws<Rejection>(() => Build(metric, tile with { GroupBy = null }));
        Assert.Throws<Rejection>(() => Build(metric, tile with { Interval = "total" }));
        Assert.Throws<Rejection>(() => Build(metric, tile with { ShowGoal = true }));
        Assert.Equal("incompatible_aggregation",
            Assert.Throws<Rejection>(() => Build(Definition("avg"), tile)).Code);
    }

    [Fact]
    public void HeatmapsAcceptAveragesAndRequireAGroupAndATimeBucket()
    {
        var metric = Definition("avg");
        var tile = Tile() with { Type = "heatmap" };
        Assert.Equal("heatmap", Build(metric, tile).Widgets.Single().Type);
        Assert.Throws<Rejection>(() => Build(metric, tile with { GroupBy = null }));
        Assert.Throws<Rejection>(() => Build(metric, tile with { Interval = "total" }));
        Assert.Throws<Rejection>(() => Build(metric, tile with { GroupBy = new("quantity") }));
    }

    private static ProposalWidget Tile() => new(new("volume"), 1, "Runs", "day", "stackedBar",
        new("team"), null, null, null, false, false);

    private static Dashboard Build(MetricDefinition metric, ProposalWidget widget)
    {
        var proposal = new ProposalDefinition(1, "Activity",
            [new("Summary", "Volume", [widget])], null, null);
        return proposal.Build(metric.Schema.ProjectId, [metric]);
    }

    private static MetricDefinition Definition(string aggregation)
    {
        var schema = Dataset.Define(new(Guid.NewGuid()), new("events"), "Events", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("team"), "Team", "text", true, true, []),
             new(new(Guid.NewGuid()), new("quantity"), "Quantity", "number", true, false, [])]);
        return new(new(Guid.NewGuid()), new("volume"), "Volume", "", "editor", schema,
            new("quantity"), aggregation, "runs", 0, [new("team")], 1, null);
    }
}

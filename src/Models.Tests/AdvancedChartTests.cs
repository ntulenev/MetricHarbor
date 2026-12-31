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
        var tile = Tile() with
        {
            Type = "heatmap"
        };
        Assert.Equal("heatmap", Build(metric, tile).Widgets.Single().Type);
        Assert.Throws<Rejection>(() => Build(metric, tile with { GroupBy = null }));
        Assert.Throws<Rejection>(() => Build(metric, tile with { Interval = "total" }));
        Assert.Throws<Rejection>(() => Build(metric, tile with { GroupBy = new("quantity") }));
    }

    [Fact]
    public void DualAxesRequireTwoAuthorizedCompatibleVersionedMetrics()
    {
        var metric = Definition("sum");
        var other = Definition("avg").Schema;
        var schema = Dataset.Define(metric.Schema.ProjectId, new("times"), "Times", "UTC", "instant",
            other.Fields);
        MetricDefinition Second(string unit)
        {
            return new(new(Guid.NewGuid()), new("elapsed"), "Elapsed", "",
            "editor", schema, new("quantity"), "avg", unit, 0, [new("team")], 1, null);
        }

        var right = Second("minutes");
        var tile = Tile() with
        {
            Type = "dualAxis",
            GroupBy = null,
            RightAxis = new(right.Key, 1)
        };
        Dashboard Pair(ProposalWidget widget, MetricDefinition second)
        {
            return new ProposalDefinition(1, "Activity", [new("Summary", "Volume", [widget])], null, null)
                .Build(metric.Schema.ProjectId, [metric, second]);
        }

        var board = Pair(tile, right);
        Assert.Single(board.Widgets);
        var published = new Dashboard(board.ProjectId, board.Id, 1, board.Design, DateTime.UtcNow);
        var template = DashboardTemplate.Capture(published, [metric, right]);
        Assert.Equal(2, template.Metrics.Length);
        var plan = new TemplatePlan(template, "Imported",
            [new(metric.Id, 1, []), new(right.Id, 1, [])], [new(null, null)]);
        var rebound = plan.Bind(board.ProjectId, [metric, right]);
        Assert.Equal(right.Id, rebound.Readings().Last().MetricId);
        Assert.NotEqual(board.Readings().Last().Id, rebound.Readings().Last().Id);
        Assert.Throws<Rejection>(() => plan.Bind(board.ProjectId, [metric]));
        Assert.Equal([metric.Id, right.Id], board.Readings().Select(w => w.MetricId).ToArray());
        var scope = new ReportScope(metric.Schema.ProjectId, "viewer", "api", null, [metric.Schema.Id]);
        Assert.False(scope.CanView(board, [metric, right]));
        var both = scope with
        {
            Allowed = [metric.Schema.Id, right.Schema.Id]
        };
        Assert.True(both.CanView(board, [metric, right]));
        Assert.Throws<Rejection>(() => Build(metric, tile));
        Assert.Throws<Rejection>(() => Pair(tile with { RightAxis = null }, right));
        Assert.Throws<Rejection>(() => Pair(tile with { GroupBy = new("team") }, right));
        Assert.Throws<Rejection>(() => Pair(tile with { Interval = "total" }, right));
        Assert.Throws<Rejection>(() => Pair(tile with { Type = "line" }, right));
        Assert.Throws<Rejection>(() => Pair(tile, Second("runs")));
    }

    [Fact]
    public void ReportChartsRejectIncompatibleInputs()
    {
        var metric = Definition("sum");
        var tile = Tile();
        Build(metric, tile with
        {
            Type = "ring",
            Interval = "total"
        });
        Build(metric, tile with
        {
            Type = "shareBar"
        });
        Build(metric, tile with
        {
            Type = "quarterBar",
            Interval = "month"
        });
        Assert.Throws<Rejection>(() => Build(metric, tile with { Type = "availability" }));
        Assert.Throws<Rejection>(() => Build(metric, tile with { Type = "ring" }));
        Assert.Throws<Rejection>(() => Build(Definition("avg"), tile with { Type = "shareBar" }));
    }

    [Fact]
    public void ShareChartsRequireACommonPopulationAtPublication()
    {
        var metric = Definition("sum");
        var schema = Dataset.Define(metric.Schema.ProjectId, new("outcomes"), "Outcomes", "UTC", "instant",
            [.. metric.Schema.Fields,
             new(new(Guid.NewGuid()), new("attempts"), "Attempts", "number", true, false, [])]);
        MetricDefinition Percentage(string calculation, FieldKey? denominator)
        {
            return new(metric.Id, metric.Key, "Rate", "", "editor", schema, new("quantity"), calculation,
                "%", 2, [new("team")], 1, null, denominatorField: denominator);
        }

        var share = Tile() with
        {
            Type = "shareBar"
        };
        var ratio = Percentage("ratioOfSums", new("attempts"));
        Assert.Equal("incompatible_aggregation",
            Assert.Throws<Rejection>(() => Build(ratio, share)).Code);
        Build(ratio, share with
        {
            Type = "bar"
        });
        var board = Build(Percentage("percentOfTotal", null), share);
        Assert.Throws<Rejection>(() => board.RequireBindings([ratio], false));
        // Historical readings remain available to the grouped fallback and raw values.
        var query = new MetricQuery(new(2028, 1, 1), new(2028, 2, 1), "day", null,
            System.Collections.Immutable.ImmutableDictionary<string, string>.Empty);
        Assert.Equal("day", board.Widgets.Single().Bind(ratio, query).Interval);
    }

    [Fact]
    public void CombinedTotalsRequireAdditiveMetricsAndMatchingDimensions()
    {
        static Dashboard Combine(string aggregation, ChartPanel panel, bool monthly = false)
        {
            var metric = Definition(aggregation);
            var first = Tile() with
            {
                Type = "bar",
                Interval = "total",
                Tab = "One"
            };
            var second = first with
            {
                Tab = "Two",
                WholeMonths = monthly
            };
            var proposal = new ProposalDefinition(1, "Activity",
                [new("Summary", "Volume", [first, second], Panel: panel)], null, null);
            return proposal.Build(metric.Schema.ProjectId, [metric]);
        }

        var matrix = new ChartPanel("Totals", "One", Mode: "matrix", Totals: true);
        Combine("sum", matrix);
        Combine("avg", matrix with
        {
            Totals = false
        });
        Assert.Throws<Rejection>(() => Combine("avg", matrix));
        Assert.Throws<Rejection>(() => Combine("avg", matrix with { Mode = "stack", Totals = false }));
        Assert.Throws<Rejection>(() => Combine("sum", matrix, true));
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

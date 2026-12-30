using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class StatisticalMetricTests
{
    [Theory]
    [InlineData("median", 50)]
    [InlineData("p50", 50)]
    [InlineData("p75", 75)]
    [InlineData("p90", 90)]
    [InlineData("p95", 95)]
    [InlineData("p99", 99)]
    public void PercentilesAcceptOnlyOrdinaryNumbers(string kind, int rank)
    {
        Assert.Equal(rank / 100m, MetricDefinition.Percentile(kind));
        Assert.Equal(kind, Define(kind).Aggregation);
        Assert.Throws<Rejection>(() => Define(kind, "summary"));
        Assert.Throws<Rejection>(() => Define(kind, "region"));
    }

    [Fact]
    public void DistinctAndShareValidateTheirMeasureAndUnits()
    {
        Assert.Equal("region", Define("countDistinct", "region").ValueField!.Value);
        Assert.Equal("amount", Define("countDistinct").ValueField!.Value);
        Assert.Throws<Rejection>(() => Define("countDistinct", "summary"));
        Assert.Throws<Rejection>(() => Define("countDistinct", "unknown"));
        Assert.Throws<Rejection>(() => Define("percentOfTotal"));
        Assert.Equal("%", Define("percentOfTotal", unit: "%").Unit);
        Assert.Throws<Rejection>(() => Define("p83"));
    }

    [Fact]
    public void RequireAnIndependentNumericWeight()
    {
        Assert.Equal("weight", Define("weightedAvg", weight: "weight").WeightField!.Value);
        foreach (var invalid in new[] { null, "amount", "region", "unknown", "summary" })
            Assert.Throws<Rejection>(() => Define("weightedAvg", weight: invalid));
        Assert.Throws<Rejection>(() => Define("sum", weight: "weight"));
    }

    [Fact]
    public void ConditionsAreTypedAndPreservedOnTheirOwnMetricOnly()
    {
        var match = new MetricCondition(new("region"), "North");
        Assert.Equal(match, Define("countIf", null, condition: match).Condition);
        Assert.Equal(match, Define("sumIf", condition: match).Condition);
        Assert.Equal("2", Define("sumIf", condition: new(new("weight"), "2.0")).Condition!.EqualsValue);
        Assert.Throws<Rejection>(() => Define("sumIf"));
        Assert.Throws<Rejection>(() => Define("sum", condition: match));
        Assert.Throws<Rejection>(() => Define("countIf", condition: match));
        Assert.Throws<Rejection>(() => Define("sumIf", condition: new(new("weight"), "wrong")));
        Assert.Throws<Rejection>(() => Define("sumIf", condition: new(new("region"), "Other")));
        Assert.Throws<Rejection>(() => Define("sumIf", condition: new(new("summary"), "1")));
    }

    [Fact]
    public void ConditionalTotalsStackButPercentilesAndDistinctCountsDoNot()
    {
        var condition = new MetricCondition(new("region"), "North");
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "day", null,
            System.Collections.Immutable.ImmutableDictionary<string, string>.Empty);
        MetricQuery Chart(MetricDefinition metric, string type)
        {
            var widget = new Widget(new(Guid.NewGuid()), type, "Totals", metric.Id, metric.Version,
                new(0, 0, 6, 6), "day", new("region"));
            return widget.Bind(metric, query);
        }
        foreach (var kind in new[] { "sumIf", "countIf" })
        {
            var metric = Define(kind, kind == "countIf" ? null : "amount", condition: condition);
            Assert.Equal("day", Chart(metric, "stackedBar").Interval);
            Assert.Equal("day", Chart(metric, "shareBar").Interval);
        }
        var percentage = Define("percentOfTotal", unit: "%");
        Assert.Equal("day", Chart(percentage, "shareBar").Interval);
        Assert.Throws<Rejection>(() => Chart(percentage, "stackedBar"));
        Assert.Throws<Rejection>(() => Chart(Define("p95"), "stackedBar"));
        Assert.Throws<Rejection>(() => Chart(Define("countDistinct"), "shareBar"));
    }

    private static MetricDefinition Define(string kind, string? value = "amount", string unit = "items",
        string? weight = null, MetricCondition? condition = null)
    {
        var schema = Dataset.Define(new(Guid.NewGuid()), new("events"), "Events", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("region"), "Region", "text", true, true, ["North", "South"]),
             new(new(Guid.NewGuid()), new("amount"), "Amount", "number", false, false, []),
             new(new(Guid.NewGuid()), new("weight"), "Weight", "number", false, false, []),
             new(new(Guid.NewGuid()), new("summary"), "Summary", "number", false, false, [], true)]);
        return new(new(Guid.NewGuid()), new("volume"), "Volume", "", "Editor", schema,
            value == null ? null : new(value), kind, unit, 2, [new("region")], 1, null,
            weightField: weight == null ? null : new(weight), condition: condition);
    }
}

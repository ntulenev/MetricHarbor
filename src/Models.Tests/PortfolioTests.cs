using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class PortfolioTests
{
    [Fact]
    public void RefusesUnconfirmedIncompatibleAndIncompleteResults()
    {
        var a = Entry(1);
        var b = Entry(3);
        Assert.Equal(4m, PortfolioTotal.Combine([a, b], true).Reading!.Value);
        Assert.Equal("unconfirmed", PortfolioTotal.Combine([a, b], false).Reason);
        Assert.Equal("calendar", PortfolioEntry.Difference([a, Entry(3, zone: "Europe/Oslo")]));
        Assert.Equal("version", PortfolioEntry.Difference([a, Entry(3, version: 2)]));
        Assert.Equal("definition", PortfolioEntry.Difference([a, Entry(3, name: "Other")]));
        Assert.Equal("unit", PortfolioEntry.Difference([a, Entry(3, unit: "hours")]));
        Assert.Equal("aggregation", PortfolioEntry.Difference([a, Entry(3, calculation: "avg")]));
        Assert.Equal("non_additive", PortfolioTotal.Combine([Entry(1, calculation: "p95"),
            Entry(3, calculation: "p95")], true).Reason);
        Assert.Equal("non_additive", PortfolioTotal.Combine([Entry(1, unit: "%"),
            Entry(3, unit: "%")], true).Reason);
        var late = b with { Total = b.Total with { Stale = true } };
        Assert.Equal("freshness", PortfolioTotal.Combine([a, late], true).Reason);
        var missing = b with { Days = b.Days with { Points = [] } };
        Assert.Equal("coverage", PortfolioTotal.Combine([a, missing], true).Reason);
        var filtered = b with { Total = b.Total with { Filters = b.Total.Filters.Add("region", "west") } };
        Assert.Equal("filters", PortfolioEntry.Difference([a, filtered]));
    }

    [Fact]
    public void RebuildsRatesFromCompletePairsInsteadOfAveragingPercentages()
    {
        var a = Entry(1, 2);
        var b = Entry(8, 8);
        var result = PortfolioTotal.Combine([a, b], true);
        Assert.Equal(90m, result.Reading!.Value);
        Assert.Equal("10", result.Reading.Rate!.Denominator);
        Assert.Equal("incomplete_pairs", PortfolioTotal.Combine([a, Entry(8, 8, excluded: 1)], true).Reason);
        Assert.Equal("zero_denominator", PortfolioTotal.Combine([a, Entry(1, -2)], true).Reason);
    }

    [Fact]
    public void RejectsDuplicateProjectsAndUnboundedRanges()
    {
        var pin = Entry(1).Selection;
        var start = new DateOnly(2028, 2, 29);
        var request = new PortfolioRequest(start, start.AddDays(1), [pin], false);
        request.Validate();
        Assert.Throws<Rejection>(() => (request with { Selections = [pin, pin] }).Validate());
        Assert.Throws<Rejection>(() => (request with { To = start.AddDays(732) }).Validate());
        Assert.Throws<Rejection>(() => (request with { Selections = [] }).Validate());
    }

    private static PortfolioEntry Entry(decimal value, decimal? denominator = null, int excluded = 0,
        string calculation = "sum", string zone = "UTC", int version = 1, string unit = "events",
        string name = "Events")
    {
        var project = new ProjectId(Guid.NewGuid());
        var schema = Dataset.Define(project, new("events"), "Events", zone, "instant",
            [new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, []),
             new(new(Guid.NewGuid()), new("attempts"), "Attempts", "number", true, false, [])]);
        var ratio = denominator.HasValue;
        var metric = new MetricDefinition(new(Guid.NewGuid()), new("volume"), name, "", "Editor", schema,
            new("count"), ratio ? "ratioOfSums" : calculation, ratio ? "%" : unit, 2, [], version, null,
            denominatorField: ratio ? new("attempts") : null);
        var point = ratio ? RateInputs.Percentage(null, null, value, denominator, excluded) :
            new Point(null, null, value);
        var series = new Series(metric.Key, version, metric.Unit, 2, new(2028, 2, 29), new(2028, 3, 1),
            zone, "total", ImmutableDictionary<string, string>.Empty, [point], DateTime.UtcNow, false, null);
        return new(new(project, new(Guid.NewGuid()), metric.Key, version), 1, metric, series,
            series with { Interval = "day", Points = [point with { Date = "2028-02-29" }] });
    }
}

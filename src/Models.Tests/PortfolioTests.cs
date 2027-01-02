using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class PortfolioTests
{
    [Fact]
    public void NavigationPrefersTheVisibleBaseReadingAndExplainsOtherSources()
    {
        var metric = Entry(1).Definition;
        var total = new Widget(new(Guid.NewGuid()), "kpi", "Total", metric.Id, metric.Version,
            new(0, 0, 4, 3), "total");
        var restricted = total with
        {
            Id = new(Guid.NewGuid()),
            Analysis = new(Holidays: [new(2028, 2, 29)])
        };
        var section = new Section(new(Guid.NewGuid()), "Events", [restricted]);
        var page = new DashboardPage(new(Guid.NewGuid()), "Summary", [section]);
        var design = new Design("Review", [page]);
        Assert.True(PortfolioSource.Locate(design, metric).CustomCalendar);
        var hidden = new Section(new(Guid.NewGuid()), "More", [total], Visibility: "collapsed");
        var other = new DashboardPage(new(Guid.NewGuid()), "Detail", [hidden]);
        var extended = design with
        {
            Pages = [page, other]
        };
        Assert.Equal("collapsed", PortfolioSource.Locate(extended, metric).Visibility);
        var visible = other with
        {
            Id = new(Guid.NewGuid()),
            Sections = [hidden with { Visibility = null }]
        };
        var all = extended with
        {
            Pages = [page, other, visible]
        };
        Assert.Equal(visible.Id, PortfolioSource.Locate(all, metric).Page);
        Assert.Throws<Rejection>(() => PortfolioSource.Locate(all, Entry(2).Definition));
    }

    [Fact]
    public void RefusesUnconfirmedIncompatibleAndIncompleteResults()
    {
        var a = Entry(1);
        var b = Entry(3);
        Assert.Equal(4m, PortfolioTotal.Combine([a, b], true).Reading!.Value);
        var partial = b with
        {
            Total = b.Total with
            {
                Points = [b.Total.Points[0] with { MissingSummand = true }]
            }
        };
        Assert.Equal("missing_inputs", PortfolioTotal.Combine([a, partial], true).Reason);
        Assert.Equal(1m, PortfolioTotal.Combine([a, Entry(0)], true).Reading!.Value);
        Assert.Null(a.InputDifference(b.Definition));
        Assert.Equal("denominator", Entry(1, 2).InputDifference(a.Definition));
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
        var late = b with
        {
            Total = b.Total with
            {
                Stale = true
            }
        };
        Assert.Equal("freshness", PortfolioTotal.Combine([a, late], true).Reason);
        var missing = b with
        {
            Days = b.Days with
            {
                Points = []
            }
        };
        Assert.Equal("coverage", PortfolioTotal.Combine([a, missing], true).Reason);
        var filtered = b with
        {
            Total = b.Total with
            {
                Filters = b.Total.Filters.Add("region", "west")
            }
        };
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

    [Fact]
    public void RefusesIncompleteQualityWithoutDiscardingTheReading()
    {
        var entry = Entry(10) with
        {
            QualityVerified = false
        };
        var total = PortfolioTotal.Combine([Entry(5), entry], true);
        Assert.Null(total.Reading);
        Assert.Equal("quality", total.Reason);
        Assert.Equal(10, entry.Total.Points[0].Value);
    }

    [Fact]
    public void ChecksOnlyOverlappingDuePeriodsIncludingTheMonthContainingTheFirstDay()
    {
        var entry = Entry(10);
        var range = new PortfolioRequest(new(2028, 2, 15), new(2028, 3, 5), [entry.Selection], true);
        var rule = new DeliveryRule("monthly", 0, null, [], 2);
        var now = new DateTime(2028, 3, 15, 0, 0, 0, DateTimeKind.Utc);
        var zone = TimeZoneInfo.Utc;
        var february = rule.Latest(now, zone)!;
        var complete = new DeliveryAssessment(february, "complete", 2, [], null);
        var schedule = new DeliverySchedule(new(Guid.NewGuid()), 1, rule, complete);
        var evidence = new DeliveryEvidence(schedule, february.Start, [new(2028, 1, 1), new(2028, 3, 1)]);
        string State(DeliveryEvidence e)
        {
            return rule.Coverage(range.From, range.To, e, now, zone);
        }

        Assert.Equal("verified", State(evidence));
        Assert.Equal("pending", State(evidence with
        {
            Pending = [february.Start]
        }));
        Assert.Equal("incomplete", State(evidence with
        {
            Unverified = [february.Start],
            Pending = [february.Start]
        }));
        Assert.Equal("verified", State(evidence with
        {
            Pending = [new(2028, 1, 1)]
        }));
        Assert.Equal("pending", State(evidence with
        {
            Schedule = schedule with
            {
                Latest = null
            }
        }));
        Assert.Equal("unchecked", State(evidence with
        {
            FirstPeriod = null
        }));
        Assert.Equal("unchecked", rule.Coverage(new(2028, 1, 1), range.To,
            evidence with
            {
                Unverified = []
            }, now, zone));
        Assert.Equal("pending", rule.Coverage(range.From, range.To,
            evidence with
            {
                Unverified = []
            }, now.AddMonths(1), zone));
        Assert.Equal("not_due", rule.Coverage(new(2028, 3, 1), range.To, evidence, now, zone));
        Assert.Equal("off", (rule with
        {
            Period = "off"
        }).Coverage(range.From, range.To, evidence, now, zone));
        Assert.Equal([new DateOnly(2028, 1, 1), new DateOnly(2027, 12, 1)],
            rule.History(new(2027, 12, 20), february.Start).ToArray());
        Assert.Empty(rule.History(february.Start, february.Start));
        Assert.Throws<Rejection>(() => rule.History(new(2020, 1, 1), february.Start));
    }

    [Theory]
    [InlineData("per cent")]
    [InlineData("pct")]
    [InlineData("percent")]
    [InlineData("basis points")]
    [InlineData("events per minute")]
    public void RefusesAmbiguousOrDerivedUnits(string unit)
    {
        var total = PortfolioTotal.Combine([Entry(62, unit: unit), Entry(62, unit: unit)], true);
        Assert.Equal("non_additive", total.Reason);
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
            series with
            {
                Interval = "day",
                Points = [point with { Date = "2028-02-29" }]
            });
    }
}

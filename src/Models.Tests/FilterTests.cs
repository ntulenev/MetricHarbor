using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class FilterTests
{
    [Fact]
    public void LocalSelectionPreservesOtherMultiValueFilters()
    {
        var a = new Field(new(Guid.NewGuid()), new("service"), "Service", "text", true, true, []);
        var b = new Field(new(Guid.NewGuid()), new("region"), "Region", "text", true, true, []);
        var schema = Dataset.Define(new(Guid.NewGuid()), new("runs"), "Runs", "UTC", "instant",
            [a, b, new(new(Guid.NewGuid()), new("hours"), "Hours", "number", true, false, [])]);
        var metric = new MetricDefinition(new(Guid.NewGuid()), new("duration"), "Duration", "", "Editor",
            schema, new("hours"), "avg", "hours", 2, [a.Key, b.Key], 1, null);
        var widget = new Widget(new(Guid.NewGuid()), "kpi", "Time", metric.Id, 1, new(0, 0, 4, 3),
            "total", FilterField: a.Id, Filters: [b.Id], LocalField: a.Id, LocalValue: "Queue");
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty, AnyOf: ImmutableDictionary<string,
                ImmutableArray<string>>.Empty.Add("service", ["Web", "Queue"]).Add("region", ["A", "B"]));
        Assert.Equal(2, widget.Bind(metric, query).AnyOf!["region"].Length);
        var pinned = widget with
        {
            From = query.From,
            To = query.To
        };
        var simple = query with
        {
            AnyOf = null
        };
        Assert.Equal(query.From, pinned.Bind(metric, simple with
        {
            From = query.From.AddDays(1)
        }).From);
        foreach (var until in new[] { query.From, query.From.AddDays(-1) })
        {
            var error = Assert.Throws<Rejection>(() => pinned.Bind(metric, simple with { To = until }));
            Assert.Equal("invalid_period", error.Code);
        }
        var monthly = widget with
        {
            WholeMonths = true
        };
        var partial = query with
        {
            From = new(2028, 2, 15),
            To = new(2028, 2, 29)
        };
        Assert.Equal(query.From, monthly.Bind(metric, partial).From);
        Assert.Equal(query.To, monthly.Bind(metric, partial).To);
        Assert.Equal(query.To, monthly.Bind(metric, query).To);
        Assert.Equal(partial.From, widget.Bind(metric, partial).From);
        Assert.Throws<Rejection>(() => (monthly with { Interval = "day" }).Bind(metric, query));
        Assert.Throws<Rejection>(() => monthly.Bind(metric, query with { To = query.From }));
        Assert.Throws<Rejection>(() => (widget with { Filters = [a.Id] }).Bind(metric, query));
    }

    [Fact]
    public void OnlyTheLinkedIdentityParticipatesAndLocalRestrictionsAreIntersected()
    {
        var field = new Field(new(Guid.NewGuid()), new("service"), "Service", "text", true, true, []);
        var schema = Dataset.Define(new(Guid.NewGuid()), new("runs"), "Runs", "UTC", "instant",
            [field, new(new(Guid.NewGuid()), new("hours"), "Hours", "number", true, false, [])]);
        var metric = new MetricDefinition(new(Guid.NewGuid()), new("duration"), "Duration", "", "Editor",
            schema, new("hours"), "avg", "hours", 2, [field.Key], 1, null);
        var widget = new Widget(new(Guid.NewGuid()), "kpi", "Duration", metric.Id, 1, new(0, 0, 4, 3),
            "total", FilterField: field.Id, LocalField: field.Id, LocalValue: "Queue");
        var choices = ImmutableDictionary<string, ImmutableArray<string>>.Empty;
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty, AnyOf: choices.Add(field.Id.ToString(), ["Queue", "Web"]));
        var match = widget.Bind(metric, query);
        Assert.False(match.Empty);
        Assert.Equal("Queue", match.Filters["service"]);
        Assert.Null(match.AnyOf);
        Assert.Equal(2, match.PageAnyOf!["service"].Length);
        var conflict = widget with
        {
            LocalValue = "Search"
        };
        Assert.True(conflict.Bind(metric, query).Empty);
        var other = field with
        {
            Id = new(Guid.NewGuid())
        };
        var unrelated = query with
        {
            AnyOf = choices.Add(other.Id.ToString(), ["Queue", "Web"])
        };
        Assert.False(conflict.Bind(metric, unrelated).Empty);
        var excessive = query with
        {
            AnyOf = choices.Add(field.Id.ToString(),
            [.. Enumerable.Range(1, 51).Select(n => n.ToString())])
        };
        Assert.Throws<Rejection>(() => widget.Bind(metric, excessive));
    }
}

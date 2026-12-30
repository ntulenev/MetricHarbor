using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class TimeAnalysisTests
{
    [Theory]
    [InlineData("previousWeek", "2028-02-22")]
    [InlineData("previousMonth", "2028-01-29")]
    [InlineData("previousYear", "2027-02-28")]
    public void ReferenceUsesCalendarBoundaries(string mode, string expected)
    {
        var query = new MetricQuery(new(2028, 2, 29), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty);
        var analysis = new TimeAnalysis(mode);
        Assert.Equal(DateOnly.Parse(expected), analysis.Reference(query).From);
        Assert.Throws<Rejection>(() => analysis.Reference(query with { From = DateOnly.MinValue }));
    }

    [Theory]
    [InlineData("previousMonth", "2028-02-29", "2028-03-01", "2028-01-29", "2028-01-30")]
    [InlineData("previousMonth", "2028-03-31", "2028-04-01", "2028-02-29", "2028-03-01")]
    [InlineData("previousMonth", "2028-02-01", "2028-03-01", "2028-01-01", "2028-02-01")]
    [InlineData("previousYear", "2029-02-28", "2029-03-01", "2028-02-28", "2028-02-29")]
    [InlineData("previousYear", "2029-02-01", "2029-03-01", "2028-02-01", "2028-03-01")]
    [InlineData("previousWeek", "2028-03-01", "2028-03-03", "2028-02-23", "2028-02-25")]
    public void ReferencePreservesSingleDaysAndCompleteMonths(string mode, string from, string to,
        string earlier, string until)
    {
        var query = new MetricQuery(DateOnly.Parse(from), DateOnly.Parse(to), "total", null,
            ImmutableDictionary<string, string>.Empty, Weekdays: [1, 2]);
        var analysis = new TimeAnalysis(mode);
        var prior = analysis.Reference(query);
        Assert.Equal(DateOnly.Parse(earlier), prior.From);
        Assert.Equal(DateOnly.Parse(until), prior.To);
        Assert.Equal(query.Weekdays, prior.Weekdays);
        Assert.Throws<Rejection>(() => analysis.Reference(query with { To = query.From }));
    }

    [Fact]
    public void WindowsUseElapsedDaysAndKeepGroupsAndNullsSeparate()
    {
        var source = new Series(new("value"), 1, "items", 2, new(2028, 2, 1), new(2028, 4, 1),
            "UTC", "day", ImmutableDictionary<string, string>.Empty,
            [new("2028-02-22", "a", 9), new("2028-02-24", "b", 6), new("2028-02-26", "a", 4),
                new("2028-02-27", "a", null), new("2028-02-29", "a", 2)], null, false, null);
        var weekly = new TimeAnalysis("rolling7").Transform(source);
        Assert.Equal(3m, weekly.Points.Last().Value);
        Assert.Null(weekly.Points[3].Value);
        Assert.Equal(5m, new TimeAnalysis("rolling30").Transform(source).Points.Last().Value);
        Assert.Equal(5m, new TimeAnalysis("rolling90").Transform(source).Points.Last().Value);
        Assert.Equal(15m, new TimeAnalysis("cumulative").Transform(source).Points.Last().Value);
        Assert.Equal(2m, source.Points.Last().Value);
    }
}

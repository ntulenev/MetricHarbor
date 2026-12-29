using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ComparisonTests
{
    [Theory]
    [InlineData("2028-03-01", "2028-04-01", "2028-02-01")]
    [InlineData("2028-01-01", "2028-04-01", "2027-10-01")]
    [InlineData("2028-03-01", "2028-03-11", "2028-02-20")]
    [InlineData("2028-03-26", "2028-03-27", "2028-03-25")]
    [InlineData("2028-10-29", "2028-10-30", "2028-10-28")]
    public void CalendarComparisonPreservesFilters(string from, string to, string earlier)
    {
        var current = new MetricQuery(DateOnly.Parse(from), DateOnly.Parse(to), "total", null,
            ImmutableDictionary<string, string>.Empty.Add("store", "north"));
        var prior = current.Previous();
        Assert.Equal(DateOnly.Parse(earlier), prior.From);
        Assert.Equal(current.From, prior.To);
        Assert.Same(current.Filters, prior.Filters);
        Assert.Throws<Rejection>(() => (current with { Interval = "day" }).Previous());
        Assert.Throws<Rejection>(() => (current with { From = DateOnly.MinValue }).Previous());
    }

    [Fact]
    public void AZeroOrMissingBaselineNeverProducesARelativePercentage()
    {
        var percent = PeriodComparison.Between(Total(90, "%"), Total(93, "%"));
        Assert.True(percent.PercentagePoints);
        Assert.Equal("-3", percent.Change);
        Assert.Null(percent.RelativePercent);
        Assert.Null(PeriodComparison.Between(Total(10), Total(null)).Change);
        var zero = PeriodComparison.Between(Total(5), Total(0));
        Assert.Equal("5", zero.Change);
        Assert.Null(zero.RelativePercent);
        Assert.Equal("25.00", PeriodComparison.Between(Total(5), Total(4)).RelativePercent);
    }

    private static Series Total(decimal? value, string unit = "orders") =>
        new(new("orders"), 1, unit, 0, new(2028, 2, 1), new(2028, 3, 1), "Europe/Oslo", "total",
            ImmutableDictionary<string, string>.Empty, [new(null, null, value)], null, false, null);
}

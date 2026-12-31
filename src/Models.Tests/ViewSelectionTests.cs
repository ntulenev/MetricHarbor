using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ViewSelectionTests
{
    [Fact]
    public void CompletePeriodsRespectLeapYearsAndQuarterBoundaries()
    {
        var day = new DateOnly(2028, 3, 10);
        var item = new ViewSelection(day, day.AddDays(1), "previousMonth", []);
        var month = item.Resolve(day);
        Assert.Equal(new DateOnly(2028, 2, 1), month.From);
        Assert.Equal(new DateOnly(2028, 3, 1), month.To);
        var quarter = (item with { Period = "previousQuarter" }).Resolve(day);
        Assert.Equal(new DateOnly(2027, 10, 1), quarter.From);
        Assert.Equal(new DateOnly(2028, 1, 1), quarter.To);
        Assert.Throws<Rejection>(() => (item with { Period = "unknown" }).Resolve(day));
        Assert.Throws<Rejection>(() => item.Resolve(DateOnly.MinValue));
    }
}

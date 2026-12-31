using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ViewSelectionTests
{
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void DashboardQuotasAreIndependentForPersonalAndTeamViews(bool team)
    {
        var day = new DateOnly(2028, 2, 29);
        var board = new DashboardId(Guid.NewGuid());
        var page = new PageId(Guid.NewGuid());
        var selection = new ViewSelection(day, day.AddDays(1), "fixed", []);
        var views = Enumerable.Range(1, 50).Select(i => new LiveView(new(Guid.NewGuid()),
            board, page, "Selection " + i, team, false, 1, 1, selection)).ToArray();

        LiveView.RequireCapacity(views[..49], team);
        LiveView.RequireCapacity(views, !team);
        var issue = Assert.Throws<Rejection>(() => LiveView.RequireCapacity(views, team));
        Assert.Equal("too_large", issue.Code);
    }

    [Fact]
    public void CompletePeriodsRespectLeapYearsAndQuarterBoundaries()
    {
        var day = new DateOnly(2028, 3, 10);
        var item = new ViewSelection(day, day.AddDays(1), "previousMonth", []);
        var month = item.Resolve(day);
        Assert.Equal(new DateOnly(2028, 2, 1), month.From);
        Assert.Equal(new DateOnly(2028, 3, 1), month.To);
        var quarter = (item with
        {
            Period = "previousQuarter"
        }).Resolve(day);
        Assert.Equal(new DateOnly(2027, 10, 1), quarter.From);
        Assert.Equal(new DateOnly(2028, 1, 1), quarter.To);
        Assert.Throws<Rejection>(() => (item with { Period = "unknown" }).Resolve(day));
        Assert.Throws<Rejection>(() => item.Resolve(DateOnly.MinValue));
    }
}

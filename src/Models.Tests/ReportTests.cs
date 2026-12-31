using System.Collections.Immutable;
using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ReportTests
{
    [Fact]
    public void CaptureChecksTheWholePageAndEveryRequestedDimension()
    {
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty);
        var widget = new Widget(new(Guid.NewGuid()), "kpi", "Orders", new(Guid.NewGuid()), 1,
            new(0, 0, 4, 3), "total");
        var section = new Section(new(Guid.NewGuid()), "Review", [widget]);
        var page = new DashboardPage(new(Guid.NewGuid()), "Overview", [section]);
        Assert.Equal(widget, Assert.Single(ReportEdition.Select(page, query)));
        Assert.Throws<Rejection>(() => ReportEdition.Select(page, query with
        {
            Filters = query.Filters.Add(Guid.NewGuid().ToString(), "North")
        }));
        Assert.Throws<Rejection>(() => ReportEdition.Select(page with
        {
            Sections = [section with { Widgets = [widget, widget with { Type = "table" }] }]
        }, query));
        Assert.Throws<Rejection>(() => ReportEdition.Select(page with
        {
            Sections = [section with { Widgets = [.. Enumerable.Repeat(widget, 17)] }]
        }, query));
    }

    [Fact]
    public void MissingDaysRequireReviewWhileZeroAndCalendarExclusionsDoNot()
    {
        var from = new DateOnly(2028, 2, 28);
        var filters = ImmutableDictionary<string, string>.Empty;
        var query = new MetricQuery(from, from.AddDays(2), "day", null, filters);
        var data = new Series(new("orders"), 1, "orders", 0, from, query.To, "UTC", "day",
            filters, [new("2028-02-28", null, 0)], null, false, null);
        var row = new ReportReading(new(Guid.NewGuid()), "Daily", new(Guid.NewGuid()), new(0, 0, 4, 5), data);
        Assert.True(row.RequiresReview(query));
        Assert.False(row.RequiresReview(query with { Holidays = [from.AddDays(1)] }));
        Assert.True((row with { Data = data with { Stale = true } })
            .RequiresReview(query with { Holidays = [from.AddDays(1)] }));
    }
}

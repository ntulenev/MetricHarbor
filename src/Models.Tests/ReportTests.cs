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
    public void IncompleteApprovalIsExplicitAndWithdrawalKeepsTheOriginalImmutable()
    {
        var now = new DateTime(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty);
        var draft = new ReportEdition(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            3, "Summary", now, now.AddDays(1), true, 1, "draft", null, null, query, []);
        Assert.Throws<Rejection>(() => draft.Approve("   ", now));
        Assert.Throws<Rejection>(() => draft.Approve("Delayed", now.AddDays(1)));
        var approved = draft.Approve(" Delayed ", now);
        Assert.Equal("Delayed", approved.Reason);
        Assert.Equal("draft", draft.Status);
        Assert.Equal("published", approved.Status);
        var withdrawn = approved.Withdraw();
        Assert.Equal("withdrawn", withdrawn.Status);
        Assert.Equal(3, withdrawn.Revision);
        Assert.Throws<Rejection>(() => withdrawn.Withdraw());
        Assert.Throws<Rejection>(() => withdrawn.Approve("Reopen", now));
    }

    [Fact]
    public void ReplaysAcceptOnlyAnEquivalentValidSelection()
    {
        var now = new DateTime(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var filters = ImmutableDictionary<string, string>.Empty;
        var choices = ImmutableDictionary<string, ImmutableArray<string>>.Empty;
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null, filters,
            AnyOf: choices.Add("region", ["West", "East"]));
        var draft = new ReportEdition(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            3, "Summary", now, now.AddDays(1), true, 1, "draft", null, null, query, []);
        void Replay(MetricQuery selection)
        {
            draft.RequireReplay(draft.Dashboard, draft.Page, draft.Publication, selection, null);
        }

        Replay(query with
        {
            AnyOf = choices.Add("region", ["East", "West", "East"])
        });
        Assert.Throws<Rejection>(() => Replay(query with { GroupBy = new("region") }));
        Assert.Throws<Rejection>(() => Replay(query with { Interval = "day" }));
        Assert.Throws<Rejection>(() => Replay(query with { Empty = true }));
        Assert.Throws<Rejection>(() => Replay(query with { Filters = filters.Add("region", "East") }));
        Assert.Throws<Rejection>(() => Replay(query with { AnyOf = choices.Add("region", ["East"]) }));
        Assert.Throws<Rejection>(() => Replay(query with { From = query.To }));
    }

    [Fact]
    public void LegacyGroupingRequiresTheSamePublicationAndPage()
    {
        var day = new DateOnly(2028, 2, 29);
        var filters = ImmutableDictionary<string, string>.Empty;
        var query = new MetricQuery(day, day.AddDays(1), "total", null, filters);
        var widget = new Widget(new(Guid.NewGuid()), "bar", "Sales", new(Guid.NewGuid()), 1,
            new(0, 0, 4, 5), "total", new("region"));
        var page = new DashboardPage(new(Guid.NewGuid()), "Sales",
            [new Section(new(Guid.NewGuid()), "Daily", [widget])]);
        var data = new Series(new("orders"), 1, "orders", 0, day, query.To, "UTC", "total",
            filters, [new(null, null, 2)], null, false, null);
        var now = new DateTime(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var captured = new ReportEdition(new(Guid.NewGuid()), new(Guid.NewGuid()), page.Id, 3,
            "Sales", now, now.AddDays(1), false, 1, "draft", null, null, query,
            [new(widget.Id, widget.Title, widget.MetricId, widget.Layout, data)]);
        Assert.True(captured.ResolveGrouping(page, 3).Single().Grouped);
        Assert.Null(captured.ResolveGrouping(page, 4).Single().Grouped);
        Assert.Null(captured.ResolveGrouping(page with
        {
            Id = new(Guid.NewGuid())
        }, 3).Single().Grouped);
        Assert.Null(captured.Readings.Single().Grouped);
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
        var filled = row.WithGaps(query);
        Assert.True(filled.RequiresReview());
        Assert.Equal(0m, filled.Data.Points[0].Value);
        Assert.Equal("2028-02-29", filled.Data.Points[1].Date);
        Assert.Null(filled.Data.Points[1].Value);
        Assert.False(row.WithGaps(query with
        {
            Holidays = [from.AddDays(1)]
        }).RequiresReview());
        Assert.True((row with
        {
            Data = data with
            {
                Stale = true
            }
        })
            .WithGaps(query with
            {
                Holidays = [from.AddDays(1)]
            }).RequiresReview());
    }
}

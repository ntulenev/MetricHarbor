using System.Collections.Immutable;
using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class TemplateTests
{
    [Fact]
    public void PublicationExportStripsIdentitiesAndPrivateDataAndRebuildsTheLayout()
    {
        var metric = Definition();
        var board = Source(metric);
        var template = DashboardTemplate.Capture(board, [metric]);
        var file = JsonSerializer.Serialize(template);
        foreach (var secret in new[] { "private", "account", "context", board.Id.ToString(),
            board.ProjectId.ToString(), metric.Id.ToString(), metric.Schema.Id.ToString(),
            metric.Schema.Fields[0].Id.ToString(), board.Design.Pages[0].Id.ToString() })
            Assert.DoesNotContain(secret, file);
        var destination = Definition();
        var draft = Plan(template, destination).Bind(destination.Schema.ProjectId, [destination]);
        Assert.NotEqual(board.Id, draft.Id);
        Assert.NotEqual(board.Design.Pages[0].Id, draft.Design.Pages[0].Id);
        Assert.NotEqual(board.Widgets.Single().Id, draft.Widgets.Single().Id);
        Assert.Equal("local", draft.Widgets.Single().LocalValue);
        Assert.Equal(destination.Id, draft.Widgets.Single().MetricId);
        Assert.Null(draft.PublishedAt);
        var unpublished = new Dashboard(board.ProjectId, board.Id, 1, board.Design, null);
        Assert.Throws<Rejection>(() => DashboardTemplate.Capture(unpublished, [metric]));
    }

    [Fact]
    public void CodesNeverResolveMissingForeignOrIncompatibleSelections()
    {
        var source = Definition();
        var template = DashboardTemplate.Capture(Source(source), [source]);
        foreach (var destination in new[] { Definition("orders"), Definition(aggregation: "avg"),
            Definition(grain: "day"), Definition(type: "date") })
            Assert.Throws<Rejection>(() => Plan(template, destination)
                .Bind(destination.Schema.ProjectId, [destination]));
        var local = Definition();
        var plan = Plan(template, local);
        Assert.Throws<Rejection>(() => plan.Bind(source.Schema.ProjectId, [local]));
        Assert.Throws<Rejection>(() => (plan with { Bindings = [] }).Bind(local.Schema.ProjectId, [local]));
        Assert.Throws<Rejection>(() => (plan with
        {
            Widgets = [new(null, null)]
        })
            .Bind(local.Schema.ProjectId, [local]));
    }

    private static MetricDefinition Definition(string unit = "releases", string aggregation = "sum",
        string grain = "instant", string type = "text")
    {
        var dataset = Dataset.Define(new(Guid.NewGuid()), new("events"), "Events", "UTC", grain,
            [new(new(Guid.NewGuid()), new("team"), "Team", type, true, true, []),
             new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, [])]);
        return new(new(Guid.NewGuid()), new("volume"), "Volume", "context", "account", dataset,
            new("count"), aggregation, unit, 0, [new("team")], 1, null);
    }

    [Fact]
    public void ReportControlsRoundTripAndRecordTargetsAreRebound()
    {
        var metric = Definition();
        var board = Source(metric);
        var page = board.Design.Pages[0];
        var section = page.Sections[0];
        var first = section.Widgets[0] with
        {
            Interval = "month",
            WholeMonths = true
        };
        var table = first with
        {
            Id = new(Guid.NewGuid()),
            Type = "table",
            Columns = ["Code", "Description"],
            Layout = new(0, 6, 12, 6)
        };
        first = first with
        {
            Record = table.Id,
            Featured = true
        };
        first.RequireRecordTable(table, metric, metric);
        Assert.Throws<Rejection>(() => first.RequireRecordTable(
            table with
            {
                FilterField = null
            }, metric, metric));
        Assert.Throws<Rejection>(() => first.RequireRecordTable(
            table with
            {
                From = new(2028, 1, 1),
                To = new(2029, 1, 1)
            }, metric, metric));
        section = section with
        {
            Widgets = [first, table],
            Visibility = "records"
        };
        page = page with
        {
            Sections = [section],
            Tables = "shown",
            Compact = true,
            SyncFilters = true
        };
        var source = new Dashboard(board.ProjectId, board.Id, 1, new("Example", [page]), DateTime.UtcNow);
        var template = DashboardTemplate.Capture(source, [metric]);
        var destination = Definition();
        var plan = Plan(template, destination) with
        {
            Widgets = [new("local", null), new("local", null)]
        };
        var copy = plan.Bind(destination.Schema.ProjectId, [destination]);
        Assert.True(copy.Design.Pages[0].Compact);
        Assert.True(copy.Design.Pages[0].SyncFilters);
        Assert.Equal(["Code", "Description"], copy.Widgets.Last().Columns!.Value.ToArray());
        var invalid = table with
        {
            Columns = ["Label", "label"]
        };
        var broken = page with
        {
            Sections = [section with { Widgets = [first, invalid] }]
        };
        Assert.Throws<Rejection>(() => new Dashboard(board.ProjectId, board.Id, 1, new("Example", [broken]), null));
        Assert.Equal("records", copy.Design.Pages[0].Sections[0].Visibility);
        Assert.NotEqual(table.Id, copy.Widgets.Last().Id);
        Assert.Equal(copy.Widgets.Last().Id, copy.Widgets.First().Record);
        Assert.All(copy.Widgets, item => Assert.True(item.WholeMonths));
    }

    private static Dashboard Source(MetricDefinition metric)
    {
        var widget = new Widget(new(Guid.NewGuid()), "line", "Daily", metric.Id, 1, new(0, 0, 6, 6),
            "day", new("team"), metric.Schema.Fields[0].Id, metric.Schema.Fields[0].Id, "private");
        var page = new DashboardPage(new(Guid.NewGuid()), "Main", [new(new(Guid.NewGuid()), "Group", [widget])]);
        return new(metric.Schema.ProjectId, new(Guid.NewGuid()), 1, new("Stability", [page]), DateTime.UtcNow);
    }

    private static TemplatePlan Plan(DashboardTemplate template, MetricDefinition metric) =>
        new(template, "Local stability", [new(metric.Id, 1, [metric.Schema.Fields[0].Id])], [new("local", null)]);
}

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

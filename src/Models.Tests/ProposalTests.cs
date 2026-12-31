using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ProposalTests
{
    [Fact]
    public void AutomaticPlacementReservesManualTilesAndUsesTheDesigner()
    {
        var metric = Definition();
        var tile = Tile();
        var trend = tile with
        {
            Interval = "week",
            Filter = new("team")
        };
        var breakdown = tile with
        {
            GroupBy = new("team")
        };
        var plan = Plan(tile, trend, breakdown, tile with
        {
            Layout = new(0, 0, 4, 3)
        });
        var result = plan.Build(metric.Schema.ProjectId, [metric]);
        Assert.Null(result.PublishedAt);
        var widgets = result.Widgets.ToArray();
        Assert.Equal(["kpi", "line", "bar", "kpi"], widgets.Select(w => w.Type));
        Assert.Equal(metric.Schema.Fields[0].Id, widgets[1].FilterField);
        Assert.Equal(new Layout(4, 0, 4, 3), widgets[0].Layout);
        foreach (var w in widgets)
            Assert.DoesNotContain(widgets, other => w != other && w.Layout.Overlaps(other.Layout));
        Assert.Equal(result.Design.Pages[0].Id, result.Design.Start);
        Assert.NotEqual(result.Id, plan.Build(metric.Schema.ProjectId, [metric]).Id);
    }

    [Fact]
    public void RejectsUnsupportedBindingsAndUnboundedLayouts()
    {
        var metric = Definition();
        var project = metric.Schema.ProjectId;
        var tile = Tile();
        void Refuse(string code, ProposalDefinition plan)
        {
            Assert.Equal(code, Assert.Throws<Rejection>(() => plan.Build(project, [metric])).Code);
        }

        Refuse("invalid_dashboard", Plan(tile) with
        {
            Format = 2
        });
        Refuse("invalid_dashboard", Plan([.. Enumerable.Repeat(tile, 17)]));
        Refuse("unknown_metric", Plan(tile with
        {
            Version = 2
        }));
        Refuse("invalid_widget", Plan(tile with
        {
            Type = "other"
        }));
        Refuse("invalid_dimension", Plan(tile with
        {
            Filter = new("count")
        }));
        Refuse("incompatible_aggregation", Plan(tile with
        {
            Calculation = "avg"
        }));
        Refuse("invalid_period", Plan(tile with
        {
            Interval = "other"
        }));
        Refuse("invalid_goal", Plan(tile with
        {
            ShowGoal = true
        }));
        Refuse("invalid_widget", Plan(tile with
        {
            Layout = new(0, 0, 1, 1)
        }));
        var box = tile with
        {
            Layout = new(0, 0, 4, 3)
        };
        Refuse("overlap", Plan(box, box));
        Assert.Throws<Rejection>(() => Plan(tile).Build(new(Guid.NewGuid()), [metric]));
    }

    [Fact]
    public void AdoptionRequiresTheSameReviewerPinsAndAudienceAndClosesExactlyOnce()
    {
        var metric = Definition();
        var input = Plan(Tile());
        var design = input.Build(metric.Schema.ProjectId, [metric]);
        var at = DateTime.UnixEpoch;
        var source = new ProposalSource(metric.Id, 1, metric.Schema.Id, 1, 1, at, at);
        var editor = new UserId(Guid.NewGuid());
        var pending = new DashboardProposal(new(Guid.NewGuid()), new(Guid.NewGuid()), "helper",
            at, input, design, [source], 1, "pending");
        var adopt = new ProposalDecision("adopt", 4);
        pending.RequireReplay(pending.Grant, Plan(Tile()));
        Assert.Throws<Rejection>(() => pending.RequireReplay(new(Guid.NewGuid()), input));
        Assert.Throws<Rejection>(() => pending.Reviewed(1, editor, at, 4, []));
        Assert.Throws<Rejection>(() => pending.Decide(1, editor, at, 4, [source], adopt));
        var review = pending.Reviewed(1, editor, at, 4, [source]);
        Assert.Throws<Rejection>(() => review.Decide(2, new(Guid.NewGuid()), at, 4, [source], adopt));
        Assert.Throws<Rejection>(() => review.Decide(2, editor, at, 5, [source], new("adopt", 5)));
        Assert.Throws<Rejection>(() => review.Decide(2, editor, at, 4, [source with { Latest = 2 }], adopt));
        Assert.Throws<Rejection>(() => review.Decide(2, editor, at, 4, [source], new("publish", 4)));
        var adopted = review.Decide(2, editor, at, 4, [source], adopt);
        Assert.Equal(design.Id, adopted.Summarize().Dashboard);
        Assert.Equal(editor, adopted.DecidedBy);
        Assert.Throws<Rejection>(() => adopted.Decide(3, editor, at, 4, [source], adopt));
        var rejected = pending.Decide(1, editor, at, 4, [], new("reject", null));
        Assert.Null(rejected.Summarize().Dashboard);
        Assert.Throws<Rejection>(() => rejected.Reviewed(2, editor, at, 4, [source]));
    }

    private static ProposalDefinition Plan(params ProposalWidget[] widgets) =>
        new(1, "Stability", [new("Summary", "Releases", [.. widgets])], null, null);

    private static ProposalWidget Tile() =>
        new(new("volume"), 1, "Releases", "total", "auto", null, null, "sum", null, false, false);

    private static MetricDefinition Definition()
    {
        var dataset = Dataset.Define(new(Guid.NewGuid()), new("events"), "Events", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("team"), "Team", "text", true, true, []),
             new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, [])]);
        return new(new(Guid.NewGuid()), new("volume"), "Volume", "context", "account", dataset,
            new("count"), "sum", "releases", 0, [new("team")], 1, null);
    }
}

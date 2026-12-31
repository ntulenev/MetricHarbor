using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class DashboardBlockTests
{
    [Fact]
    public void DescriptionsAndNoticesRespectExplicitAudienceAndKeepTheirOrder()
    {
        var note = new DashboardBlock("info", "above", "**Releases** by team", true, null,
            "https://docs.example.invalid/releases");
        var description = note with
        {
            Kind = "description",
            Public = false
        };
        var warning = note with
        {
            Kind = "warning",
            Placement = "below",
            Dashboard = new(Guid.NewGuid())
        };
        var board = Design(description, note, warning);
        var visible = board.ForExternalReaders().Design.Pages[0].Sections[0];
        Assert.Collection(visible.Blocks!.Value, first => Assert.Equal(note, first),
            last => Assert.Equal(warning, last));
        Assert.Equal(3, board.Design.Pages[0].Sections[0].Blocks!.Value.Length);
        Assert.Throws<Rejection>(() => Design(description, description));
        Assert.Throws<Rejection>(() => Design([.. Enumerable.Repeat(note, 13)]));
        Assert.Throws<Rejection>(() => Design(note with { Placement = "overlay" }));
        Assert.Throws<Rejection>(() => Design(note with { Kind = "html" }));
        Assert.Throws<Rejection>(() => Design(note with { Text = new string('x', 4001) }));
    }

    [Theory]
    [InlineData("javascript:alert(1)")]
    [InlineData("//docs.example.invalid")]
    [InlineData("https://user@docs.example.invalid")]
    [InlineData("https://docs.example.invalid\\page")]
    [InlineData("https://docs.example.invalid/\nnext")]
    [InlineData("http://docs.example.invalid")]
    public void RefusesUnsafeDocumentation(string address)
    {
        var block = new DashboardBlock("success", "above", "Stable", false, null, address);
        Assert.Throws<Rejection>(() => Design(block));
    }

    [Fact]
    public void RecordVisibilityIsOptionalAndRejectsUnknownModes()
    {
        var original = Design();
        var page = original.Design.Pages.Single();
        Assert.Null(page.Tables);
        Dashboard Rebuild(string tables, string visibility)
        {
            var section = page.Sections.Single() with
            {
                Visibility = visibility
            };
            var updated = page with
            {
                Tables = tables,
                Sections = [section]
            };
            return new(original.ProjectId, original.Id, 1, new("Example", [updated]), null);
        }

        Assert.Equal("hidden", Rebuild("hidden", "records").Design.Pages.Single().Tables);
        Assert.Throws<Rejection>(() => Rebuild("off", "records"));
        Assert.Throws<Rejection>(() => Rebuild("shown", "off"));
    }

    [Fact]
    public void TabGroupsNeedDistinctSiblingChartsAndOneDefault()
    {
        var panel = new ChartPanel("Distribution", "Group");
        var first = new Widget(new(Guid.NewGuid()), "bar", "Orders", new(Guid.NewGuid()), 1,
            new(0, 0, 6, 6), "month", Tab: "Group");
        var second = first with
        {
            Id = new(Guid.NewGuid()),
            Tab = "Source"
        };
        panel.Validate([first, second]);
        Assert.Throws<Rejection>(() => panel.Validate([first]));
        Assert.Throws<Rejection>(() => panel.Validate([first, second with { Tab = "group" }]));
        Assert.Throws<Rejection>(() => panel.Validate([first, second with { Type = "kpi" }]));
        Assert.Throws<Rejection>(() => (panel with { DefaultTab = "Other" }).Validate([first, second]));
    }

    private static Dashboard Design(params DashboardBlock[] blocks)
    {
        var section = new Section(new(Guid.NewGuid()), "Summary", [], [.. blocks]);
        var page = new DashboardPage(new(Guid.NewGuid()), "Overview", [section]);
        return new(new(Guid.NewGuid()), new(Guid.NewGuid()), 1, new("Stability", [page]), null);
    }
}

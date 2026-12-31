using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ChartAnnotationTests
{
    [Fact]
    public void ExplanationsAreBoundToTimeChartsAndFilteredInBothProjections()
    {
        var item = Chart();
        var note = Event();
        var shared = note with
        {
            Public = true,
            Title = "Release",
            Through = note.From.AddDays(2)
        };
        var dashboard = Build(item with
        {
            Annotations = [note, shared]
        });
        var outside = dashboard.ForExternalReaders();
        Assert.Equal(2, dashboard.Widgets.Single().Annotations!.Value.Length);
        Assert.Equal(shared, Assert.Single(outside.Widgets.Single().Annotations!.Value));
        var widget = outside.Design.Pages[0].Sections[0].Widgets[0];
        Assert.Equal(shared, Assert.Single(widget.Annotations!.Value));
        Assert.Same(outside, outside.ForExternalReaders());
        Build(item with
        {
            Interval = "hour",
            Annotations = [note with { Hour = 0 }]
        });
        Build(item with
        {
            Type = "bar",
            Annotations = [note with { Group = "West" }]
        });
    }

    [Fact]
    public void InvalidAndExcessEventsCannotEnterADesign()
    {
        var note = Event();
        var annotated = Chart() with
        {
            Annotations = [note]
        };
        Assert.Throws<Rejection>(() => Build(annotated with { Interval = "total" }));
        Assert.Throws<Rejection>(() => Build(annotated with { Type = "table" }));
        Assert.Throws<Rejection>(() => Build(annotated with
        {
            Annotations = [.. Enumerable.Repeat(note, 33)]
        }));
        foreach (var invalid in new[] { note with { Through = note.From.AddDays(-1) },
            note with { Kind = "unknown" }, note with { Text = new string('x', 601) },
            note with { Hour = 20 }, note with { Title = " " } })
            Assert.Throws<Rejection>(() => Build(annotated with { Annotations = [invalid] }));
        Assert.Throws<Rejection>(() => Build(annotated with
        {
            GroupBy = null,
            Annotations = [note with { Group = "East" }]
        }));
        Assert.Throws<Rejection>(() => Build(annotated with
        {
            Interval = "hour",
            Annotations = [note with { Hour = 24 }]
        }));
    }

    private static ChartAnnotation Event() => new(new(2028, 2, 29), null, null, null, "incident",
        "Delayed build", "Retries increased the queue time.", false);

    private static Widget Chart() => new(new(Guid.NewGuid()), "line", "Runs", new(Guid.NewGuid()),
        1, new(0, 0, 6, 6), "day", new("team"));

    private static Dashboard Build(Widget chart)
    {
        var section = new Section(new(Guid.NewGuid()), "Summary", [chart]);
        var page = new DashboardPage(new(Guid.NewGuid()), "Overview", [section]);
        return new(new(Guid.NewGuid()), new(Guid.NewGuid()), 1, new("Stability", [page]), null);
    }
}

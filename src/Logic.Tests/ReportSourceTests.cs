using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

using Moq;

namespace MetricHarbor.Logic.Tests;

public sealed class ReportSourceTests
{
    [Fact]
    public async Task SwitchKeepsMonthlyPeriodsAndRecordLinksAsync()
    {
        var project = new ProjectId(Guid.NewGuid());
        Dataset Schema(string key)
        {
            return Dataset.Define(project, new(key), key, "UTC", "instant",
            [new(new(Guid.NewGuid()), new("team"), "Team", "text", true, true, []),
             new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, [])]);
        }

        var old = Schema("previous");
        var target = Schema("replacement");
        var metric = new MetricDefinition(new(Guid.NewGuid()), new("volume"), "Volume", "", "Editor",
            old, new("count"), "sum", "items", 0, [new("team")], 1, null);
        var table = new Widget(new(Guid.NewGuid()), "table", "Items", metric.Id, 1, new(0, 6, 12, 6),
            "total", new("team"), Filters: [old.Fields[0].Id], WholeMonths: true);
        var chart = table with
        {
            Id = new(Guid.NewGuid()),
            Type = "bar",
            Layout = new(0, 0, 12, 6),
            Interval = "month",
            Record = table.Id
        };
        var clock = Mock.Of<IClock>(c => c.Now == new DateTime(2028, 2, 20));
        var page = new DashboardPage(new(Guid.NewGuid()), "Report",
            [new(new(Guid.NewGuid()), "Delivery", [chart, table])], Compact: true);
        var board = new Dashboard(project, new(Guid.NewGuid()), 1, new("Overview", [page]), clock.Now);
        var data = new Mock<IDataStore>();
        data.Setup(x => x.GetAsync(project, target.Id)).ReturnsAsync(target);
        var catalog = new Mock<ICatalog>();
        var versions = new List<MetricDefinition> { metric };
        catalog.Setup(x => x.ListAsync(project, false, null, 0, null, null, null, null))
            .ReturnsAsync(() => versions.ToArray());
        catalog.Setup(x => x.SaveAsync(It.IsAny<MetricDefinition>())).Callback<MetricDefinition>(versions.Add);
        var boards = new Mock<IBoardStore>();
        boards.Setup(x => x.ListAsync(project, It.IsAny<bool>(), null, 0, null, null))
            .ReturnsAsync([board]);
        var saved = new List<Dashboard>();
        boards.Setup(x => x.SaveAsync(It.IsAny<Dashboard>())).Callback<Dashboard>(saved.Add);
        var switcher = new SourceSwitcher(data.Object, catalog.Object, boards.Object, clock,
            Mock.Of<IReviewGuard>());
        await switcher.SwitchAsync(project, new(old.Id, target.Id), new(Guid.NewGuid()));
        Assert.Equal(2, saved.Count);
        foreach (var copy in saved)
        {
            Assert.True(copy.Design.Pages.Single().Compact);
            Assert.Equal(table.Id, copy.Widgets.First().Record);
            Assert.All(copy.Widgets, w =>
            {
                Assert.True(w.WholeMonths);
                Assert.Equal(2, w.MetricVersion);
                Assert.Equal(target.Fields[0].Id, w.LinkedFields().Single());
            });
        }
    }
}

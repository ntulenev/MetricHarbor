using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Logic;
using MetricHarbor.Models;

using Moq;

namespace MetricHarbor.Logic.Tests;

public sealed class PublicationTests
{
    [Theory]
    [InlineData(17, 16, 2, true)]
    [InlineData(8, 4, 3, true)]
    [InlineData(2, 0, 2, false)]
    public async Task ValidateEveryWidgetBeforePublishingAsync(int count, int capacity, int reads,
        bool accepted)
    {
        var project = Project.Create(new("demo"), "Demo", new(Guid.NewGuid()));
        var actor = new Actor("issuer", "editor", "Editor", false);
        var schema = Dataset.Define(project.Id, new("orders"), "Orders", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, [])]);
        var metric = new MetricDefinition(new(Guid.NewGuid()), new("volume"), "Volume", "", "editor",
            schema, new("count"), "sum", "orders", 0, [], 1, null);
        var widgets = Enumerable.Range(0, count).Select(i => new Widget(new(Guid.NewGuid()), "kpi",
            "Orders", metric.Id, 1, new(0, i * 3, 6, 3), "total"));
        var section = new Section(new(Guid.NewGuid()), "Totals", [.. widgets]);
        var page = new DashboardPage(new(Guid.NewGuid()), "Overview", [section]);
        var draft = new Dashboard(project.Id, new(Guid.NewGuid()), 1, new("Orders", [page]), null);
        var work = new Mock<IWork>();
        work.Setup(x => x.RunAsync(It.IsAny<Func<Task<Dashboard>>>(), false, CancellationToken.None, false))
            .Returns((Func<Task<Dashboard>> action, bool _, CancellationToken _, bool _) => action());
        var access = new Mock<IAccess>();
        access.Setup(x => x.EnterAsync(actor, project.Id, true, false))
            .ReturnsAsync(new Scope(project, "editor", Guid.NewGuid().ToString(), "api"));
        var store = new Mock<IBoardStore>();
        store.Setup(x => x.ListAsync(project.Id, false, draft.Id, 0, null, null)).ReturnsAsync([draft]);
        var catalog = new Mock<ICatalog>(MockBehavior.Strict);
        catalog.Setup(x => x.PinnedAsync(project.Id, It.IsAny<IEnumerable<Widget>>())).ReturnsAsync([metric]);
        var clock = new Mock<IClock>();
        clock.SetupGet(x => x.Now).Returns(DateTime.UnixEpoch);
        var verified = 0;
        var calls = 0;
        catalog.Setup(x => x.ReadPageAsync(It.IsAny<(MetricDefinition, MetricQuery)[]>(), DateTime.UnixEpoch))
            .Returns(((MetricDefinition, MetricQuery)[] batch, DateTime _) =>
            {
                calls++;
                if (batch.Length > capacity)
                    throw new Rejection("too_many_points");
                verified += batch.Length;
                return Task.FromResult(Array.Empty<Series>());
            });
        var service = new Boards(work.Object, access.Object, store.Object, catalog.Object,
            Mock.Of<IRegistry>(), clock.Object, Mock.Of<IReviewGuard>());
        Task<Dashboard> PublishAsync()
        {
            return service.SaveAsync(actor, project.Id, draft.Id, null, draft.Revision, CancellationToken.None);
        }
        if (accepted)
        {
            Assert.Equal(DateTime.UnixEpoch, (await PublishAsync()).PublishedAt);
            Assert.Equal(count, verified);
        }
        else
            Assert.Equal("too_many_points", (await Assert.ThrowsAsync<Rejection>(PublishAsync)).Code);
        Assert.Equal(reads, calls);
        store.Verify(x => x.SaveAsync(It.IsAny<Dashboard>()), accepted ? Times.Once() : Times.Never());
    }
}

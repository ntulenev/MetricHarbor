using MetricHarbor.Abstractions;
using MetricHarbor.Logic;
using MetricHarbor.Models;

using Moq;

namespace MetricHarbor.Logic.Tests;

public sealed class AccessTests
{
    [Fact]
    public async Task SnapshotRequiresCurrentMembershipAndActiveAccountAsync()
    {
        var member = new UserId(Guid.NewGuid());
        var project = Project.Create(new("demo"), "Demo", member);
        var actor = new Actor("issuer", "reader", "Reader", false);
        var current = new Account(member, actor.Name, false, false, 1);
        var registry = new Mock<IRegistry>(MockBehavior.Strict);
        registry.Setup(r => r.SnapshotAsync(actor, project.Id)).ReturnsAsync(() => (current, project));
        var access = new Access(registry.Object, Mock.Of<IBootstrap>(), Mock.Of<IGrantStore>(),
            Mock.Of<IClock>());
        Assert.Equal("admin", (await access.EnterAsync(actor, project.Id, false, false)).Role);
        current = current with
        {
            Blocked = true
        };
        var blocked = await Assert.ThrowsAsync<Rejection>(() =>
            access.EnterAsync(actor, project.Id, false, false));
        Assert.Equal("forbidden", blocked.Message);
        current = current with
        {
            Blocked = false,
            Id = new(Guid.NewGuid()),
            Portal = true
        };
        var denied = await Assert.ThrowsAsync<Rejection>(() =>
            access.EnterAsync(actor, project.Id, false, false));
        Assert.Equal("not_found", denied.Message);
    }

    [Fact]
    public async Task ProjectUpdatesAlwaysUseTheLockedRosterAsync()
    {
        var member = new UserId(Guid.NewGuid());
        var project = Project.Create(new("demo"), "Demo", member);
        var actor = new Actor("issuer", "admin", "Admin", false);
        var registry = new Mock<IRegistry>(MockBehavior.Strict);
        registry.Setup(r => r.IdentifyAsync(actor, false))
            .ReturnsAsync(new Account(member, actor.Name, false, false, 1));
        registry.Setup(r => r.LoadAsync(project.Id, true)).ReturnsAsync(project);
        var access = new Access(registry.Object, Mock.Of<IBootstrap>(), Mock.Of<IGrantStore>(),
            Mock.Of<IClock>());
        Assert.Equal("admin", (await access.EnterAsync(actor, project.Id, true, false)).Role);
        registry.Verify(r => r.LoadAsync(project.Id, true), Times.Once);
    }

    [Fact]
    public async Task DeniedPrincipalCannotTouchGrantAsync()
    {
        var project = Project.Create(new("demo"), "Demo", new(Guid.NewGuid()));
        var registry = new Mock<IRegistry>();
        registry.Setup(x => x.LoadAsync(project.Id, true)).ReturnsAsync(project);
        var grants = new Mock<IGrantStore>();
        var clock = new Mock<IClock>();
        clock.SetupGet(c => c.Now).Returns(DateTime.UnixEpoch);
        var expired = new IntegrationGrant(new(Guid.NewGuid()), project.Id, "test", "writer", [new(Guid.NewGuid())], DateTime.UnixEpoch, false, 1, null);
        grants.Setup(x => x.ListAsync(project.Id, 0, null, "test")).ReturnsAsync([expired]);
        var access = new Access(registry.Object, Mock.Of<IBootstrap>(), grants.Object, clock.Object);
        var result = await Assert.ThrowsAsync<Rejection>(() => access.EnterAsync(new("issuer", "test", "test", true), project.Id, true, false));
        Assert.Equal("forbidden", result.Message);
        grants.Verify(x => x.TouchAsync(It.IsAny<IntegrationGrant>()), Times.Never);
    }
}

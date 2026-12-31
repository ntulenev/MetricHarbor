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
        var project = new ProjectId(Guid.NewGuid());
        var actor = new Actor("issuer", "reader", "Reader", false);
        var user = new UserId(Guid.NewGuid());
        var registry = new Mock<IRegistry>(MockBehavior.Strict);
        registry.SetupSequence(r => r.MembershipAsync(actor, project))
            .ReturnsAsync((user, false, false, "viewer"))
            .ReturnsAsync((user, true, false, "viewer"))
            .ReturnsAsync((user, false, false, (string?)null));
        var access = new Access(registry.Object, Mock.Of<IBootstrap>(), Mock.Of<IGrantStore>(),
            Mock.Of<IClock>());
        var read = await access.ReportAsync(actor, project);
        Assert.Equal(project, read.ProjectId);
        Assert.Equal("viewer", read.Role);
        Assert.Throws<Rejection>(() => read.Demand("admin editor"));
        var blocked = await Assert.ThrowsAsync<Rejection>(() => access.ReportAsync(actor, project));
        Assert.Equal("forbidden", blocked.Message);
        var denied = await Assert.ThrowsAsync<Rejection>(() => access.ReportAsync(actor, project));
        Assert.Equal("not_found", denied.Message);
    }

    [Theory]
    [InlineData(true, "viewer")]
    [InlineData(false, "editor")]
    public async Task DemoReportRequiresAnActiveViewerAsync(bool archived, string role)
    {
        var project = new ProjectId(Guid.NewGuid());
        var actor = new Actor("issuer", "demo", "Demo", Channel: "demo");
        var registry = new Mock<IRegistry>(MockBehavior.Strict);
        registry.Setup(r => r.MembershipAsync(actor, project))
            .ReturnsAsync((new UserId(Guid.NewGuid()), false, archived, role));
        var access = new Access(registry.Object, Mock.Of<IBootstrap>(), Mock.Of<IGrantStore>(),
            Mock.Of<IClock>());
        var denied = await Assert.ThrowsAsync<Rejection>(() => access.ReportAsync(actor, project));
        Assert.Equal("forbidden", denied.Message);
    }

    [Fact]
    public async Task RegistrationFallbackDoesNotGivePortalAdministratorsReportAccessAsync()
    {
        var project = Project.Create(new("sample"), "Sample", new(Guid.NewGuid()));
        var actor = new Actor("issuer", "new", "New");
        var registry = new Mock<IRegistry>(MockBehavior.Strict);
        registry.Setup(r => r.MembershipAsync(actor, project.Id))
            .ReturnsAsync(((UserId, bool, bool, string?)?)null);
        registry.Setup(r => r.IdentifyAsync(actor, false))
            .ReturnsAsync(new Account(new(Guid.NewGuid()), actor.Name, true, false, 1));
        registry.Setup(r => r.LoadAsync(project.Id, false)).ReturnsAsync(project);
        var access = new Access(registry.Object, Mock.Of<IBootstrap>(), Mock.Of<IGrantStore>(),
            Mock.Of<IClock>());
        var denied = await Assert.ThrowsAsync<Rejection>(() => access.ReportAsync(actor, project.Id));
        Assert.Equal("not_found", denied.Message);
        var member = await Assert.ThrowsAsync<Rejection>(() => access.ReadMemberAsync(actor, project.Id));
        Assert.Equal("not_found", member.Code);
    }

    [Theory]
    [InlineData("viewer")]
    [InlineData("editor")]
    [InlineData("admin")]
    public async Task MemberReadsUseTheCurrentOwnerAndRequireAnActiveProjectAsync(string role)
    {
        var project = new ProjectId(Guid.NewGuid());
        var actor = new Actor("issuer", "reader", "Reader");
        var owner = new UserId(Guid.NewGuid());
        var registry = new Mock<IRegistry>(MockBehavior.Strict);
        registry.SetupSequence(r => r.MembershipAsync(actor, project))
            .ReturnsAsync((owner, false, false, role))
            .ReturnsAsync((owner, false, true, role))
            .ReturnsAsync((owner, true, false, role))
            .ReturnsAsync((owner, false, false, (string?)null));
        var access = new Access(registry.Object, Mock.Of<IBootstrap>(), Mock.Of<IGrantStore>(),
            Mock.Of<IClock>());
        Task<UserId> ReadAsync()
        {
            return access.ReadMemberAsync(actor, project);
        }
        Assert.Equal(owner, await ReadAsync());
        Assert.Equal("forbidden", (await Assert.ThrowsAsync<Rejection>(ReadAsync)).Code);
        Assert.Equal("forbidden", (await Assert.ThrowsAsync<Rejection>(ReadAsync)).Code);
        Assert.Equal("not_found", (await Assert.ThrowsAsync<Rejection>(ReadAsync)).Code);
    }

    [Fact]
    public async Task MemberReadsRejectVisitorsServicesAndDemoBeforeQueryingAsync()
    {
        var project = new ProjectId(Guid.NewGuid());
        var registry = new Mock<IRegistry>(MockBehavior.Strict);
        var access = new Access(registry.Object, Mock.Of<IBootstrap>(), Mock.Of<IGrantStore>(),
            Mock.Of<IClock>());
        var service = new Actor("issuer", "service", "Service", Service: true);
        var demo = new Actor("issuer", "reader", "Reader", Channel: "demo");
        foreach (var actor in new[] { Actor.Visitor, service, demo })
        {
            var denial = await Assert.ThrowsAsync<Rejection>(() => access.ReadMemberAsync(actor, project));
            Assert.Equal("forbidden", denial.Code);
        }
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

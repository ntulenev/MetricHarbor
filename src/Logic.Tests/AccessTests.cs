using MetricHarbor.Abstractions;
using MetricHarbor.Logic;
using MetricHarbor.Models;

using Moq;

namespace MetricHarbor.Logic.Tests;

public sealed class AccessTests
{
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

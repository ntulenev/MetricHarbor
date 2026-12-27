using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ProjectTests
{
    [Fact]
    public void LastAdminSurvivesRejectedChange()
    {
        var admin = new UserId(Guid.NewGuid());
        var project = Project.Create(new ProjectSlug("synthetic"), "Synthetic", admin);
        Assert.Throws<Rejection>(() => project.Assign(admin, "viewer", 1));
        Assert.Equal("admin", project.Role(admin));
        Assert.Equal(1, project.Revision);
        Assert.Throws<Rejection>(() => new DatasetId(Guid.Empty));
        Assert.Throws<Rejection>(() => new MetricKey("Upper"));
    }
}

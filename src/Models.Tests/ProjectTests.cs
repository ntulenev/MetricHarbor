using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ProjectTests
{
    [Fact]
    public void TransferAndSuspensionPreserveOneActiveAdministrator()
    {
        var a = new UserId(Guid.NewGuid());
        var b = new UserId(Guid.NewGuid());
        var state = Project.Create(new ProjectSlug("sample"), "Sample", a);
        Assert.Throws<Rejection>(() => state.Handover(a, a, 1));
        var transferred = state.Handover(a, b, 1);
        Assert.Null(transferred.Role(a));
        Assert.Equal("admin", transferred.Role(b));
        var archive = transferred.Assign(a, "admin", 2).Configure("Sample", true, 3);
        var suspended = archive.SuspendAdministrator(b);
        Assert.True(suspended.Archived);
        Assert.Throws<Rejection>(() => suspended.SuspendAdministrator(a));
    }

    [Fact]
    public void SharingRequiresAnActiveProjectAndEndsOnArchive()
    {
        var project = Project.Create(new ProjectSlug("example"), "Example", new UserId(Guid.NewGuid()));
        Assert.False(project.AnonymousViewer);
        var shared = project.SetAnonymousViewer(true, project.Revision);
        Assert.True(shared.AnonymousViewer);
        Assert.Throws<Rejection>(() => shared.SetAnonymousViewer(false, project.Revision));
        var renamed = shared.Configure("Updated", false, shared.Revision);
        var assigned = renamed.Assign(new UserId(Guid.NewGuid()), "viewer", renamed.Revision);
        Assert.True(assigned.AnonymousViewer);
        Assert.False(assigned.SetAnonymousViewer(false, assigned.Revision).AnonymousViewer);
        var archived = assigned.Configure("Updated", true, assigned.Revision);
        Assert.False(archived.AnonymousViewer);
        Assert.Throws<Rejection>(() => archived.SetAnonymousViewer(true, archived.Revision));
        Assert.False(archived.Configure("Updated", false, archived.Revision).AnonymousViewer);
    }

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

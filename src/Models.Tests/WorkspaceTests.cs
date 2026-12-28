using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class WorkspaceTests
{
    [Theory]
    [InlineData("editor", "history", true)]
    [InlineData("editor", "correct", true)]
    [InlineData("editor", "migration-panel", false)]
    [InlineData("admin", "cutover", true)]
    [InlineData("admin", "access-review", false)]
    [InlineData("portal", "grant-backup", true)]
    public void SeparateProjectWorkFromPublicAndServiceAccess(string role, string action, bool write)
    {
        var project = Project.Create(new ProjectSlug("sample"), "Sample", new UserId(Guid.NewGuid()));
        var scope = new Scope(project, role, "operator", "browser");
        WorkspaceAction.Demand(scope, action, write);
        foreach (var other in new[]
        {
            scope with { Channel = "public" },
            scope with { Channel = "demo" },
            scope with { Allowed = [new DatasetId(Guid.NewGuid())] },
            scope with { Role = "writer" },
            scope with { Role = "viewer" }
        })
        {
            var error = Assert.Throws<Rejection>(() => WorkspaceAction.Demand(other, action, write));
            Assert.Equal("forbidden", error.Code);
        }
    }

    [Fact]
    public void EditorsCannotPromoteAndArchivedProjectsRejectChanges()
    {
        var project = Project.Create(new ProjectSlug("sample"), "Sample", new UserId(Guid.NewGuid()));
        var scope = new Scope(project, "editor", "operator", "browser");
        Assert.Throws<Rejection>(() => WorkspaceAction.Demand(scope, "cutover", true));
        Assert.Throws<Rejection>(() => WorkspaceAction.Demand(scope, "revoke-selected", true));
        var archived = scope with
        {
            Project = project.Configure(project.Name, true, project.Revision)
        };
        var error = Assert.Throws<Rejection>(() => WorkspaceAction.Demand(archived, "correct", true));
        Assert.Equal("archived", error.Code);
        WorkspaceAction.Demand(archived, "health", false);
    }
}

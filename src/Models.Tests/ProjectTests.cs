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
        var widget = new Widget(new(Guid.NewGuid()), "kpi", "Orders", new(Guid.NewGuid()), 1,
            new(0, 0, 6, 3), "total");
        var section = new Section(new(Guid.NewGuid()), "Sales", [widget]);
        var page = new DashboardPage(new(Guid.NewGuid()), "Orders", [section]);
        var board = new Dashboard(project.Id, new(Guid.NewGuid()), 3, new("Sales", [page]), DateTime.UtcNow);
        var pin = new PublicationApproval(board.Id, board.Revision);
        var selection = new PublicSelection([pin]);
        Assert.Throws<Rejection>(() => project.Approve(new([pin, pin]), [board], 1));
        Assert.Throws<Rejection>(() => project.Approve(new([pin with { Revision = 2 }]), [board], 1));
        Assert.Throws<Rejection>(() => project.Approve(selection, [], 1));
        Assert.Throws<Rejection>(() => project.Approve(selection, [new(new(Guid.NewGuid()), board.Id, 3,
            board.Design, DateTime.UtcNow)], 1));
        Assert.Throws<Rejection>(() => project.Approve(selection, [new(project.Id, board.Id, 3,
            board.Design, null)], 1));
        var shared = project.Approve(selection, [board], project.Revision);
        var rotated = shared.Approve(selection with
        {
            Rotate = true
        }, [board], shared.Revision);
        Assert.NotEqual(shared.PublicAddress, rotated.PublicAddress);
        Assert.Null(rotated.Approve(new([]), [], rotated.Revision).PublicAddress);
        Assert.Throws<Rejection>(() => board.ForVisitor(shared.PublicAddress!, []));
        var safe = board.ForVisitor(shared.PublicAddress!, selection.Publications);
        Assert.Equal(shared.PublicAddress, safe.ProjectId);
        Assert.Equal(board.Id, safe.Id);
        Assert.True(shared.AnonymousViewer);
        Assert.Throws<Rejection>(() => shared.Withdraw(project.Revision));
        var renamed = shared.Configure("Updated", false, shared.Revision);
        var assigned = renamed.Assign(new UserId(Guid.NewGuid()), "viewer", renamed.Revision);
        Assert.True(assigned.AnonymousViewer);
        Assert.False(assigned.Withdraw(assigned.Revision).AnonymousViewer);
        var archived = assigned.Configure("Updated", true, assigned.Revision);
        Assert.False(archived.AnonymousViewer);
        Assert.Throws<Rejection>(() => archived.Approve(selection, [board], archived.Revision));
        Assert.False(archived.Configure("Updated", false, archived.Revision).AnonymousViewer);
    }

    [Fact]
    public void VisitorProjectionDropsRecordTablesAndUnapprovedDetailDestinations()
    {
        var table = new Widget(new(Guid.NewGuid()), "table", "Records", new(Guid.NewGuid()), 1,
            new(0, 0, 6, 5), "day");
        var chart = table with
        {
            Id = new(Guid.NewGuid()),
            Type = "bar",
            Record = table.Id
        };
        var detail = new DetailLink(new(Guid.NewGuid()), new(Guid.NewGuid()));
        var other = chart with
        {
            Id = new(Guid.NewGuid()),
            Record = null,
            Detail = detail,
            Layout = new(0, 5, 6, 5)
        };
        var section = new Section(new(Guid.NewGuid()), "Sales", [chart, other]);
        var records = new Section(new(Guid.NewGuid()), "Private", [table], Visibility: "records");
        var page = new DashboardPage(new(Guid.NewGuid()), "Sales", [section, records]);
        var board = new Dashboard(new(Guid.NewGuid()), new(Guid.NewGuid()), 3, new("Example", [page]),
            DateTime.UnixEpoch);
        var pin = new PublicationApproval(board.Id, board.Revision);
        var address = new ProjectId(Guid.NewGuid());
        var visible = board.ForVisitor(address, [pin]);
        Assert.Single(visible.Design.Pages[0].Sections);
        Assert.Null(visible.Widgets.First().Record);
        Assert.Null(visible.Widgets.Last().Detail);
        Assert.Equal(detail, board.ForVisitor(address, [pin, new(detail.Dashboard, 1)]).Widgets.Last().Detail);
        Assert.Equal(3, board.Widgets.Count());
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

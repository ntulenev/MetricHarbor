using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class DetailLinkTests
{
    [Fact]
    public void DetailsRequireTheSamePublishedPageAndTheExactGroupingField()
    {
        var group = new FieldId(Guid.NewGuid());
        var widget = new Widget(new(Guid.NewGuid()), "table", "Readings", new(Guid.NewGuid()), 1,
            new(0, 0, 6, 6), "total", FilterField: group);
        var page = new DashboardPage(new(Guid.NewGuid()), "Services",
            [new(new(Guid.NewGuid()), "Results", [widget])]);
        var board = new Dashboard(new(Guid.NewGuid()), new(Guid.NewGuid()), 1,
            new("Operations", [page]), DateTime.UtcNow);
        var link = new DetailLink(board.Id, page.Id);
        link.RequireTarget(board, group);
        link.RequireTarget(board, null);
        Assert.Throws<Rejection>(() => link.RequireTarget(board, new(Guid.NewGuid())));
        Assert.Throws<Rejection>(() => link.RequireTarget(null, group));
        var retired = link with
        {
            Page = new(Guid.NewGuid())
        };
        Assert.Throws<Rejection>(() => retired.RequireTarget(board, group));
    }
}

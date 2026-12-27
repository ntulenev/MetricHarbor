using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class LayoutTests
{
    [Fact]
    public void AdjacentWidgetsFitButOverlapDoesNot()
    {
        var a = new Layout(0, 0, 6, 4);
        Assert.False(a.Overlaps(new(6, 0, 6, 4)));
        Assert.True(a.Overlaps(new(5, 0, 6, 4)));
        Assert.Throws<Rejection>(() => new Layout(11, 0, 2, 4).Validate());
    }
}

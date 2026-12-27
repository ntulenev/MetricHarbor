using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class RevisionTests
{
    [Fact]
    public void StaleWriteIsRejected()
    {
        Revision.Check(1, 1);
        Assert.Throws<Rejection>(() => Revision.Check(1, 2));
    }
}

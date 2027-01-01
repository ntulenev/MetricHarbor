using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ReconciliationTests
{
    [Fact]
    public void SeparatesRepeatedObservationsFromAcceptedVolume()
    {
        var first = Accepted() with { Inserted = 2 };
        var second = Accepted() with { Unchanged = 1, Updated = 1 };
        var rejected = Accepted() with { Status = "rejected", Rejected = 2 };
        var run = Reconciliation.Summarize([(first, ["a", "b"]), (second, ["b", "c"]), (rejected, [])]);
        Assert.Equal(4, run.AcceptedRows);
        Assert.Equal(3, run.DistinctKeys);
        Assert.Equal(3, run.Receipts.Length);
        Assert.Null(Reconciliation.Summarize([(first, [])]).DistinctKeys);
    }

    [Fact]
    public void BoundsTheManifestBeforeQueryingHistory()
    {
        var ids = Enumerable.Range(0, 51).Select(_ => new BatchId(Guid.NewGuid())).ToArray();
        Reconciliation.Validate(ids[..50]);
        Assert.Throws<Rejection>(() => Reconciliation.Validate(ids));
        Assert.Throws<Rejection>(() => Reconciliation.Validate([]));
    }

    private static Receipt Accepted() => new(new(Guid.NewGuid()), "accepted", 0, 0, 0, null,
        null, null, DateTime.UnixEpoch, "rest", "collector", null, null);
}

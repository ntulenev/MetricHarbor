using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class WorkspaceTests
{
    [Fact]
    public void RefuseRepeatedRowsAndPreserveTheReviewedSelection()
    {
        var schema = Dataset.Define(new(Guid.NewGuid()), new("events"), "Events", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, [])]);
        var change = new CorrectionItem(new(Guid.NewGuid()), 1, "-12");
        var order = new CorrectionOrder(schema.Id, "count", [change], new(1, null, null), "Recount");
        Assert.Equal("-12", Assert.Single(order.Validate(schema).Changes).Value);
        var duplicate = order with
        {
            Changes = [change, change]
        };
        Assert.Equal("duplicate_key", Assert.Throws<Rejection>(() => duplicate.Validate(schema)).Message);
        Assert.Single(order.Changes);
    }

    [Fact]
    public void ValidateDeliveryManifestAndRejectMalformedFingerprints()
    {
        var plan = new DeliveryPlan(new(Guid.NewGuid()), 1, null, null, new(1, null, null),
            1, null, [new string('a', 64)]);
        plan.Validate();
        Assert.Throws<Rejection>(() => (plan with { Chunks = ["wrong"] }).Validate());
        Assert.Throws<Rejection>(() => (plan with { Count = 0 }).Validate());
    }
}

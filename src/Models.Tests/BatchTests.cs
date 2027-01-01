using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class BatchTests
{
    [Fact]
    public void ServiceReviewDependsOnReplacementsRatherThanNewRows()
    {
        var rows = Enumerable.Repeat(ImmutableDictionary<string, FieldValue>.Empty, 30).ToImmutableArray();
        var batch = new ImportBatch(new(Guid.NewGuid()), 1, "upsert", rows);
        batch.CheckWriterImpact(0);
        batch.CheckWriterImpact(25);
        Assert.Equal("review_required", Assert.Throws<Rejection>(() => batch.CheckWriterImpact(26)).Code);
    }

    [Fact]
    public void WholeBatchValidatesBeforeWrite()
    {
        var schema = Dataset.Define(new(Guid.NewGuid()), new("orders"), "Orders", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, [])]);
        var row = ImmutableDictionary<string, FieldValue>.Empty.Add("observedAt", new("text", "2028-02-29T08:00:00Z")).Add("count", new("number", "12"));
        var batch = new ImportBatch(new(Guid.NewGuid()), 1, "upsert", [row]);
        Assert.Single(batch.Validate(schema));
        Assert.Equal(2, Assert.Throws<Rejection>(() => (batch with { Rows = [row, row] }).Validate(schema)).Row);
        Assert.Equal("invalid_field_type", Assert.Throws<Rejection>(() => (batch with { Rows = [row.SetItem("count", new("text", "12"))] }).Validate(schema)).Message);
    }
}

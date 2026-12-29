using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class RateTests
{
    [Fact]
    public void PairedTotalsDistinguishZeroFromMissing()
    {
        Assert.Equal(90m, RateInputs.Percentage(null, null, 9m, 10m, 2).Value);
        Assert.Equal(0m, RateInputs.Percentage(null, null, 0m, 1m, 0).Value);
        Assert.Null(RateInputs.Percentage(null, null, 9m, 0m, 0).Value);
        Assert.Null(RateInputs.Percentage(null, null, null, null, 2).Value);
        Assert.Throws<Rejection>(() => RateInputs.Percentage(null, null, null, 1m, 2));
    }

    [Fact]
    public void BothFieldsMustBeDistinctOrdinaryNumbersInTheSameSchema()
    {
        var schema = Dataset.Define(new(Guid.NewGuid()), new("runs"), "Runs", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("success"), "Success", "number", true, false, []),
                new(new(Guid.NewGuid()), new("runs"), "Runs", "number", true, false, []),
                new(new(Guid.NewGuid()), new("p95"), "Percentile", "number", true, false, [], true)]);
        MetricDefinition Create(string numerator, string denominator)
        {
            return new(new(Guid.NewGuid()),
            new("rate"), "Success rate", "", "Editor", schema, new(numerator), "ratioOfSums", "%", 1,
            [], 1, null, null, new(denominator));
        }

        Assert.Equal("runs", Create("success", "runs").DenominatorField?.Value);
        Assert.Throws<Rejection>(() => Create("success", "p95"));
        Assert.Throws<Rejection>(() => Create("p95", "runs"));
        Assert.Throws<Rejection>(() => Create("success", "success"));
        Assert.Throws<Rejection>(() => Create("success", "unknown"));
    }
}

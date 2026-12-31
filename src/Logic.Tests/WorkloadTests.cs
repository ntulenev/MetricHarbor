using System.Diagnostics.Metrics;

using MetricHarbor.Abstractions;

namespace MetricHarbor.Logic.Tests;

public sealed class WorkloadTests
{
    [Fact]
    public void QueueLagRejectsNegativeTimeAndUnboundedLabels()
    {
        var samples = new List<(string Workload, double Milliseconds)>();
        var lag = Operations.QueueLag;
        using var listener = new MeterListener();
        listener.InstrumentPublished = (instrument, source) =>
        {
            if (instrument == lag)
                source.EnableMeasurementEvents(instrument);
        };
        listener.SetMeasurementEventCallback<double>((instrument, value, tags, _) =>
        {
            var tag = Assert.Single(tags.ToArray());
            Assert.Equal("workload", tag.Key);
            Assert.Equal("ms", instrument.Unit);
            samples.Add((Assert.IsType<string>(tag.Value), value));
        });
        listener.Start();

        Operations.RecordWork(Operations.QueueLag, Workload.Alert, TimeSpan.FromSeconds(4));
        Operations.RecordWork(Operations.QueueLag, Workload.Review, TimeSpan.FromSeconds(-3));
        Operations.RecordWork(Operations.QueueLag, (Workload)789, TimeSpan.FromMilliseconds(1));

        Assert.Equal([("alert", 4000d), ("review", 0d), ("general", 1d)], samples);
    }
}

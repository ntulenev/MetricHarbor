using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class AlertRuleTests
{
    [Fact]
    public void SameDayCorrectionRefreshesResolvedEvidenceWithoutReopening()
    {
        var day = new DateOnly(2028, 2, 29);
        var reading = new AlertReading(day, 11, null, true, 1);
        var closed = new AlertWatch(new(Guid.NewGuid()), new("orders"), 1, "Orders", "count",
            new("above", 10, "warning", true), 5, reading, "resolved");
        var corrected = closed.Observe(reading with
        {
            Value = 15
        });
        Assert.Equal("resolved", corrected.State);
        Assert.Equal(6, corrected.Revision);
        Assert.Equal(15, corrected.Reading!.Value);
        Assert.Same(corrected, corrected.Observe(corrected.Reading));
        Assert.Same(corrected, corrected.Observe(reading with
        {
            Day = day.AddDays(-1)
        }));
        Assert.Equal("open", corrected.Observe(reading with
        {
            Day = day.AddDays(1)
        }).State);
    }

    [Theory]
    [InlineData("above")]
    [InlineData("target")]
    [InlineData("missing")]
    [InlineData("change")]
    [InlineData("baseline")]
    public void PartialDaysNeverStartOrResolveAnIncident(string kind)
    {
        var day = new DateOnly(2028, 3, 1);
        var yesterday = day.AddDays(-1);
        var rule = new AlertRule(kind, 10, "warning", true, 1, 1, 1);
        var values = new Dictionary<DateOnly, decimal?> { [day] = 8, [yesterday] = 12 };
        var goal = new MetricGoal("atMost", "10");
        var reading = AlertReading.Evaluate(rule, goal, day, values, new HashSet<DateOnly> { day });
        Assert.Null(reading.Violation);
        Assert.Null(reading.Value);
        Assert.Equal(0, reading.Streak);
        Assert.True(reading.Active(rule, true));
        Assert.False(reading.Active(rule, false));
        var prior = AlertReading.Evaluate(rule, goal, day, values, new HashSet<DateOnly> { yesterday });
        if (kind is "change" or "baseline")
        {
            Assert.Null(prior.Reference);
            Assert.Null(prior.Violation);
        }
        else
            Assert.False(prior.Violation);
    }

    [Fact]
    public void MovingMeanExcludesTodayAndGapsInterruptStreaks()
    {
        var rule = new AlertRule("baseline", 20, "warning", true, 2, 2, 2);
        var day = new DateOnly(2028, 3, 1);
        var values = new Dictionary<DateOnly, decimal?>
        {
            [day] = 24,
            [day.AddDays(-1)] = 16,
            [day.AddDays(-2)] = 8,
            [day.AddDays(-3)] = 12
        };
        var reading = AlertReading.Evaluate(rule, null, day, values);
        Assert.Equal(12, reading.Reference);
        Assert.True(reading.Active(rule, false));
        values.Remove(day.AddDays(-3));
        Assert.False(AlertReading.Evaluate(rule, null, day, values).Active(rule, false));
        values.Remove(day.AddDays(-1));
        var unknown = AlertReading.Evaluate(rule, null, day, values);
        Assert.Null(unknown.Violation);
        Assert.True(unknown.Active(rule, true));
        values[day.AddDays(-1)] = 22;
        values[day.AddDays(-2)] = 21;
        values[day.AddDays(-3)] = 23;
        Assert.False(AlertReading.Evaluate(rule, null, day, values).Active(rule, true));
        Assert.Throws<Rejection>(() => (rule with { WindowDays = 1 }).Validate(null));
        Assert.Throws<Rejection>(() => (rule with { Consecutive = 0 }).Validate(null));
        Assert.Throws<Rejection>(() => (rule with { Recovery = 31 }).Validate(null));
    }

    [Fact]
    public void QuietHoursAreHalfOpenAndWrapMidnight()
    {
        var policy = new AlertSubscription(true, false, 21, 7);
        var day = new DateTime(2028, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        Assert.False(policy.CanSend(day));
        Assert.False(policy.CanSend(day.AddHours(21)));
        Assert.True(policy.CanSend(day.AddHours(7)));
        Assert.True((policy with
        {
            QuietFrom = 7
        }).CanSend(day));
        Assert.False((policy with
        {
            Enabled = false
        }).CanSend(day.AddHours(12)));
        Assert.Throws<Rejection>(() => (policy with { QuietUntil = 24 }).Validate());
    }

    [Fact]
    public void MissingDiffersFromZeroAndUnknown()
    {
        var rule = new AlertRule("above", 2, "critical", true);
        rule.Validate(null);
        Assert.True(rule.Breach(3, null, null));
        Assert.False(rule.Breach(2, null, null));
        Assert.Null(rule.Breach(null, null, null));
        var missing = rule with
        {
            Kind = "missing",
            Threshold = null
        };
        Assert.True(missing.Breach(null, null, null));
        Assert.False(missing.Breach(0, null, null));
        Assert.True((rule with
        {
            Kind = "below"
        }).Breach(-5, null, null));
    }

    [Fact]
    public void MovementUsesAbsolutePercentageAndTargetUsesPinnedDirection()
    {
        var movement = new AlertRule("change", 10, "warning", true);
        Assert.True(movement.Breach(-90, -100, null));
        Assert.False(movement.Breach(9.1m, 10, null));
        Assert.Null(movement.Breach(9, 0, null));
        var target = movement with
        {
            Kind = "target",
            Threshold = null
        };
        Assert.Throws<Rejection>(() => target.Validate(null));
        var goal = new MetricGoal("atLeast", "20");
        target.Validate(goal);
        Assert.True(target.Breach(19, null, goal));
        Assert.False(target.Breach(20, null, goal));
        Assert.Throws<Rejection>(() => (movement with { Threshold = -1 }).Validate(null));
        Assert.Throws<Rejection>(() => (movement with { Severity = "unknown" }).Validate(null));
        Assert.Throws<Rejection>(() => (movement with { Kind = "unknown" }).Validate(null));
    }
}

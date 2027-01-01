using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class DeliveryRuleTests
{
    [Fact]
    public void GraceUsesElapsedTimeAndLocalDays()
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Oslo");
        var now = new DateTime(2026, 3, 30, 0, 0, 0, DateTimeKind.Utc);
        var rule = new DeliveryRule("daily", 2, null, [], 1);
        var due = rule.Latest(now, zone)!;
        Assert.Equal(new DateOnly(2026, 3, 29), due.Start);
        Assert.Equal(TimeSpan.FromHours(23), due.Until - due.From);
        Assert.Equal(now, due.Due);
        Assert.Equal(due.Start.AddDays(-1), rule.Latest(now.AddTicks(-1), zone)!.Start);
        Assert.Equal(new DateOnly(2026, 3, 23), (rule with
        {
            Period = "weekly"
        }).Latest(now, zone)!.Start);
        Assert.Null((rule with
        {
            Period = "off"
        }).Latest(now, zone));
    }

    [Fact]
    public void DistinguishesLateOldPartialAndCompleteWindows()
    {
        var rule = new DeliveryRule("weekly", 0, new("team"), ["East", "West"], 3);
        var window = rule.Window(new(2026, 1, 5), TimeZoneInfo.Utc);
        var empty = new WindowCoverage(0, [], null, null, null);
        string Status(WindowCoverage evidence)
        {
            return rule.Assess(window, evidence, window.Due).Status;
        }

        Assert.Equal("pending", rule.Assess(window, empty, window.Due.AddSeconds(-1)).Status);
        Assert.Equal("missing_delivery", Status(empty));
        Assert.Equal("old_observations", Status(empty with
        {
            Delivered = window.Until,
            LastObservation = window.From.AddDays(-1)
        }));
        Assert.Equal("missing_groups", Status(empty with
        {
            Rows = 4,
            Present = ["East"]
        }));
        Assert.Equal("incomplete", Status(empty with
        {
            Rows = 2,
            Present = rule.Groups
        }));
        Assert.Equal("complete", Status(empty with
        {
            Rows = 3,
            Present = rule.Groups
        }));
    }

    [Fact]
    public void MonthlyGraceCrossesTheWeekendAndHandlesLeapDay()
    {
        var rule = new DeliveryRule("monthly", 8, null, [], 1) { GraceBusinessDays = 1 };
        var deadline = new DateTime(2024, 3, 4, 8, 0, 0, DateTimeKind.Utc);
        var january = rule.Latest(deadline.AddTicks(-1), TimeZoneInfo.Utc)!;
        Assert.Equal(new DateOnly(2024, 1, 1), january.Start);
        var february = rule.Next(january, TimeZoneInfo.Utc);
        Assert.Equal(deadline, february.Due);
        Assert.Equal(february, rule.Latest(deadline, TimeZoneInfo.Utc));
        Assert.Equal(new DateOnly(2024, 3, 1), rule.Next(february, TimeZoneInfo.Utc).Start);
    }

    [Fact]
    public void RefusesInvalidThresholdsAndIncompatibleDimensions()
    {
        var schema = Dataset.Define(new(Guid.NewGuid()), new("events"), "Events", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("team"), "Team", "text", true, true, ["East", "West"]),
             new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, [])]);
        var rule = new DeliveryRule("daily", 0, new("team"), ["East"], 1);
        rule.Validate(schema);
        Assert.Throws<Rejection>(() => (rule with { GraceBusinessDays = 21 }).Validate(schema));
        Assert.Throws<Rejection>(() => (rule with { Period = "other" }).Validate(schema));
        Assert.Throws<Rejection>(() => (rule with { GraceHours = -1 }).Validate(schema));
        Assert.Throws<Rejection>(() => (rule with { MinimumRows = 0 }).Validate(schema));
        Assert.Throws<Rejection>(() => (rule with { Groups = ["East", "East"] }).Validate(schema));
        Assert.Throws<Rejection>(() => (rule with { Groups = ["South"] }).Validate(schema));
        Assert.Throws<Rejection>(() => (rule with { GroupField = new("count") }).Validate(schema));
    }
}

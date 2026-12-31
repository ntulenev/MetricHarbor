using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ReviewScheduleTests
{
    [Fact]
    public void LeapMonthUsesCompleteCalendarAndSkipsMissedCutoffs()
    {
        var cadence = new ReviewCadence("monthly", true);
        var end = cadence.Boundary(new DateOnly(2028, 3, 5));
        Assert.Equal(new DateOnly(2028, 3, 1), end);
        Assert.Equal(new DateOnly(2028, 2, 1), cadence.Shift(end, false));
        var state = Schedule(cadence);
        var done = state.Complete(end, new EditionId(Guid.NewGuid()));
        Assert.Equal(2, done.Skipped);
        Assert.Equal(new DateOnly(2028, 4, 1), done.Next);
        Assert.Equal(new DateOnly(2028, 5, 1), done.Following);
        Assert.Throws<Rejection>(() => done.Complete(end, done.Draft!));
    }

    [Fact]
    public void WeeksStartOnMondayAndFailuresPauseAfterThreeAttempts()
    {
        var weekly = new ReviewCadence("weekly", true);
        Assert.Equal(new DateOnly(2027, 12, 27), weekly.Boundary(new DateOnly(2028, 1, 2)));
        var schedule = Schedule(weekly);
        Assert.True(schedule.Fail(false).Cadence.Enabled);
        Assert.False(schedule.Fail(false).Fail(false).Fail(false).Cadence.Enabled);
        Assert.False(schedule.Fail(true).Cadence.Enabled);
        Assert.Throws<Rejection>(() => (weekly with { Frequency = "hourly" }).Boundary(schedule.Next));
    }

    private static ReviewSchedule Schedule(ReviewCadence cadence) =>
        new(new(Guid.NewGuid()), "Orders", 1, cadence, "UTC", new(2028, 1, 1), 2, "scheduled", 0);
}

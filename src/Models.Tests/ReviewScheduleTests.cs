using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ReviewScheduleTests
{
    [Fact]
    public void SundayCatchUpAndRetryShareTheDispatchCalendar()
    {
        var now = new DateTime(2028, 1, 2, 12, 0, 0, DateTimeKind.Utc);
        var weekly = Schedule(new("weekly", true)) with
        {
            Next = new(2027, 12, 27),
            Zone = "UTC"
        };
        var forecast = ReportCapacity.Forecast(now, [], [weekly]);
        Assert.Equal(54, forecast.Plan!.Runs);
        Assert.Equal(forecast.Weekly, forecast.Plan.Runs);
        var retry = weekly with
        {
            DispatchAt = now.AddMinutes(5),
            Status = "retrying"
        };
        var slots = Enumerable.Repeat(new ReportSlot(now.AddSeconds(15), "draft", false), 200).ToArray();
        Assert.Null(ReportCapacity.Forecast(now, slots, [retry]).Plan!.Constraint);
        var midnight = now.Date.AddDays(1);
        Assert.Equal(53, ReportCapacity.Forecast(now, slots,
            [retry with { DispatchAt = midnight }]).Plan!.Runs);
        var held = Enumerable.Repeat(new ReportSlot(now.AddMinutes(6), "draft", false), 200).ToArray();
        Assert.Equal(retry.DispatchAt, ReportCapacity.Forecast(now, held, [retry]).Plan!.Constraint!.At);
    }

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

    [Fact]
    public void PausingPreservesHistoryAndRefusesDueWork()
    {
        var schedule = Schedule(new("monthly", true));
        var prepared = schedule.Complete(schedule.Next, new(Guid.NewGuid()));
        var paused = prepared.Pause("view changed");
        Assert.False(paused.Cadence.Enabled);
        Assert.Equal(prepared.Draft, paused.Draft);
        Assert.Equal(prepared.Revision + 1, paused.Revision);
        Assert.Throws<Rejection>(() => paused.Complete(paused.Next, new(Guid.NewGuid())));
        Assert.Throws<Rejection>(() => prepared.Pause("prepared"));
    }

    [Fact]
    public void ForecastCountsCorrectionsOnceAndSimulatesCompetingRunsWithoutMutations()
    {
        var now = new DateTime(2028, 1, 3, 0, 0, 0, DateTimeKind.Utc);
        var first = Schedule(new("weekly", true)) with
        {
            Next = new(2028, 1, 3)
        };
        var second = first with
        {
            View = new(Guid.NewGuid())
        };
        var retained = Enumerable.Repeat(new ReportSlot(now.AddDays(1), "draft", false), 197);
        ReportSlot[] slots = [.. retained, new(now.AddDays(2), "published", true),
            new(now.AddDays(3), "withdrawn", false), new(now, "draft", false)];
        var forecast = ReportCapacity.Forecast(now, slots, [first, second, Schedule(new("monthly", false))]);
        var plan = Assert.IsType<CapacityPlan>(forecast.Plan);
        Assert.Equal(199, forecast.Used);
        Assert.Equal(now.AddDays(1), forecast.FirstExpiry);
        Assert.Equal((197, 1, 1, 1), (plan.Drafts, plan.Published, plan.Withdrawn, plan.Corrections));
        var conflict = Assert.IsType<RunConstraint>(plan.Constraint);
        Assert.Equal(now, conflict.At);
        Assert.Equal(1, conflict.Available);
        Assert.Contains(first.View, conflict.Views);
        Assert.Contains(second.View, conflict.Views);
        Assert.Equal(2, plan.Pauses.Length);
        Assert.All(plan.Pauses, p => Assert.Null(p.Constraint));
        Assert.Equal(plan.Runs, plan.Pauses.Sum(s => s.Avoided));
        Assert.True(first.Cadence.Enabled);
        var expires = slots.Select(s => s.Expires).ToArray();
        Assert.Throws<Rejection>(() => ReportCapacity.RequireSchedule(now, expires, [first, second]));
        ReportCapacity.RequireSchedule(now, expires, [first]);
    }

    [Fact]
    public void PauseCanDelayAConflictAndExpiryAtTheCutoffFreesItsSlot()
    {
        var now = new DateTime(2028, 1, 3, 0, 0, 0, DateTimeKind.Utc);
        var first = Schedule(new("weekly", true)) with
        {
            Next = new(2028, 1, 10)
        };
        var second = first with
        {
            View = new(Guid.NewGuid())
        };
        var retained = Enumerable.Repeat(new ReportSlot(now.AddDays(30), "draft", false), 199);
        var capacity = ReportCapacity.Forecast(now, [.. retained, new(now.AddDays(7), "draft", false)],
            [first, second]);
        var plan = Assert.IsType<CapacityPlan>(capacity.Plan);
        Assert.Equal(now.AddDays(7), plan.Constraint?.At);
        Assert.Equal(1, plan.Constraint?.Available);
        Assert.All(plan.Pauses, p => Assert.Equal(now.AddDays(14), p.Constraint?.At));
        Assert.Null(ReportCapacity.Forecast(now, [], [first.Pause()]).Plan?.Constraint);
    }

    [Fact]
    public void AnnualDemandIncludesOccupiedSlotsAndReleasesExpiredCorrections()
    {
        var now = new DateTime(2028, 1, 3, 0, 0, 0, DateTimeKind.Utc);
        var weekly = new ReviewCadence("weekly", true);
        var enabled = Enumerable.Range(0, 4)
            .Select(_ => Schedule(weekly) with { Next = new(2028, 1, 3) }).ToArray();
        var projected = ReportCapacity.Measure(0, enabled);
        Assert.Equal(216, projected.Annual);
        Assert.Equal("report_capacity", Assert.Throws<Rejection>(() =>
            ReportCapacity.RequireSchedule(now, [], enabled)).Code);
        enabled[0] = enabled[0].Pause();
        Assert.Equal(162, ReportCapacity.Measure(0, enabled).Annual);
        var corrections = Enumerable.Repeat(now.AddDays(365), 41).ToArray();
        ReportCapacity.RequireSchedule(now, corrections, enabled);
        Assert.Throws<Rejection>(() => ReportCapacity.RequireSchedule(now,
            [.. corrections, now.AddDays(365)], enabled));
        ReportCapacity.RequireSchedule(now, [.. corrections, now.AddDays(1)], enabled);
        ReportCapacity.RequireSlot(199);
        Assert.Throws<Rejection>(() => ReportCapacity.RequireSlot(200));
    }

    [Fact]
    public void ApprovalRequiresReviewedTeamSelectionAndPublication()
    {
        var view = new LiveView(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            "Orders", true, false, 2, 5, new(new(2028, 1, 1), new(2028, 2, 1), "fixed", []));
        ReviewSchedule.RequireApproval(view, 2, 5);
        Assert.Equal("forbidden", Assert.Throws<Rejection>(() =>
            ReviewSchedule.RequireApproval(view with
            {
                Team = false
            }, 2, 5)).Code);
        Assert.Equal("missing_revision", Assert.Throws<Rejection>(() =>
            ReviewSchedule.RequireApproval(view, null, 5)).Code);
        Assert.Equal("missing_revision", Assert.Throws<Rejection>(() =>
            ReviewSchedule.RequireApproval(view, 2, null)).Code);
        Assert.Equal("stale_revision", Assert.Throws<Rejection>(() =>
            ReviewSchedule.RequireApproval(view, 1, 5)).Code);
        Assert.Equal("stale_revision", Assert.Throws<Rejection>(() =>
            ReviewSchedule.RequireApproval(view, 2, 3)).Code);
    }

    [Fact]
    public void FirstDispatchStartsAtApprovalAndRetriesUseTheirOwnEligibility()
    {
        var state = Schedule(new("monthly", true));
        var now = new DateTime(2028, 1, 31, 18, 9, 0, DateTimeKind.Utc);
        var due = state.DueAt(now);
        Assert.Equal(now, due);
        var delayed = now.AddMinutes(11);
        Assert.Equal(TimeSpan.FromMinutes(11), delayed - due);
        Assert.Equal(delayed.AddMinutes(5), state.Fail(false).DueAt(delayed));
        Assert.Null(state.Fail(true).DueAt(delayed));
        var prepared = state.Complete(state.Next, new(Guid.NewGuid()));
        Assert.Equal(new DateTime(2028, 2, 1, 0, 0, 0, DateTimeKind.Utc), prepared.DueAt(delayed));
        var obsolete = prepared.Pause("review");
        Assert.Null(obsolete.DueAt(now));
        Assert.Equal(prepared.Draft, obsolete.Draft);
        var retired = obsolete.Pause("view deleted", now);
        Assert.Equal(now, retired.RetiredAt);
        Assert.Throws<Rejection>(() => retired.Pause());
    }

    [Theory]
    [InlineData(3, 6, 4)]
    [InlineData(10, 30, 5)]
    public void WeeklyDispatchTracksLocalMondayThroughDstTransitions(int month, int day, int hour)
    {
        var monday = new DateOnly(2028, month, day);
        var state = Schedule(new("weekly", true)) with
        {
            Zone = "America/New_York",
            Next = monday
        };
        var prepared = state.Complete(monday, new(Guid.NewGuid()));
        var expected = monday.AddDays(7).ToDateTime(new(hour, 0), DateTimeKind.Utc);
        Assert.Equal(expected, prepared.DueAt(expected.AddDays(-7)));
    }

    private static ReviewSchedule Schedule(ReviewCadence cadence) =>
        new(new(Guid.NewGuid()), "Orders", 1, cadence, "UTC", new(2028, 1, 1), 2, "scheduled", 0);
}

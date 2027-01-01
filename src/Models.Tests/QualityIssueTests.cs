using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class QualityIssueTests
{
    [Fact]
    public void OnlyOutstandingFindingsAcceptNewFollowUps()
    {
        var time = DateTime.UtcNow;
        var issue = Open(time);
        issue.RequireActive();
        issue.Change(new("acknowledge", null, null), issue.Revision, time).RequireActive();
        Assert.Throws<Rejection>(() => issue.Retire(time).RequireActive());
        var resolved = issue with
        {
            State = "resolved"
        };
        Assert.Throws<Rejection>(resolved.RequireActive);
    }

    [Fact]
    public void RechecksPreserveAcknowledgementAndResolveOnlyTheMatchingPeriod()
    {
        var time = DateTime.UtcNow;
        var issue = Open(time);
        var acknowledged = issue.Change(new("acknowledge", null, null), issue.Revision, time);
        var schedule = new DeliverySchedule(issue.Dataset, issue.RuleRevision, issue.Rule, issue.Evidence);
        Assert.Same(acknowledged, QualityIssue.Reconcile(schedule, issue.Evidence, acknowledged, time));
        var another = issue.Evidence with
        {
            Window = issue.Rule.Next(issue.Evidence.Window, TimeZoneInfo.Utc)
        };
        Assert.Throws<Rejection>(() => QualityIssue.Reconcile(schedule, another, acknowledged, time));
        var complete = issue.Evidence with
        {
            Status = "complete",
            Rows = 1
        };
        var closed = QualityIssue.Reconcile(schedule, complete, acknowledged, time)!;
        Assert.Equal("resolved", closed.State);
        Assert.Null(QualityIssue.Reconcile(schedule, complete, null, time));
        Assert.Throws<Rejection>(() => closed.Change(new("comment", null, "late"), closed.Revision, time));
        var reopened = QualityIssue.Reconcile(schedule, issue.Evidence, closed, time)!;
        Assert.Equal("open", reopened.State);
        Assert.Equal(issue.Id, reopened.Id);
        Assert.Equal("retired", reopened.Retire(time).State);
    }

    [Fact]
    public void RejectsMixedActionsBlankNotesAndLostUpdates()
    {
        var time = DateTime.UtcNow;
        var issue = Open(time);
        var user = new UserId(Guid.NewGuid());
        var next = issue.Change(new("assign", user, null), issue.Revision, time);
        Assert.Equal(user, next.Assignee);
        Assert.Throws<Rejection>(() => next.Change(new("comment", null, "test"), issue.Revision, time));
        Assert.Throws<Rejection>(() => next.Change(new("comment", null, "   "), next.Revision, time));
        Assert.Throws<Rejection>(() => next.Change(new("acknowledge", user, null), next.Revision, time));
        Assert.Throws<Rejection>(() => next.Change(new("resolve", null, null), next.Revision, time));
    }

    private static QualityIssue Open(DateTime time)
    {
        var rule = new DeliveryRule("daily", 1, null, [], 1);
        var evidence = rule.Assess(rule.Latest(time, TimeZoneInfo.Utc)!, new(0, [], null, null, null), time);
        var schedule = new DeliverySchedule(new(Guid.NewGuid()), 2, rule, evidence);
        return QualityIssue.Reconcile(schedule, evidence, null, time)!;
    }
}

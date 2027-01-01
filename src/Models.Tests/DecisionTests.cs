using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class DecisionTests
{
    [Fact]
    public void ReassignmentAndReopeningKeepSourceAndPriorRevisionsIntact()
    {
        var first = Record(Published(), 0);
        var editor = new UserId(Guid.NewGuid());
        var due = DateOnly.FromDateTime(_now);
        var owned = first.Change(new("assign", first.Actor, due), 1, editor, _now);
        var moved = owned.Change(new("assign", editor, due.AddDays(1)), 2, first.Actor, _now);
        var done = moved.Change(new("close", null, null), 3, editor, _now);
        var reopened = done.Change(new("reopen", null, null), 4, editor, _now);
        var released = reopened.Change(new("release", null, null), 5, editor, _now);
        Assert.Null(first.Owner);
        Assert.Equal(first.Actor, owned.Owner);
        Assert.Equal(editor, owned.Actor);
        Assert.Equal(editor, reopened.Owner);
        Assert.Equal(due.AddDays(1), done.Due);
        Assert.True(done.Closed);
        Assert.False(reopened.Closed);
        Assert.Equal(6, released.Revision);
        Assert.Null(released.Owner);
        Assert.Null(released.Due);
        Assert.Equal(first.Source, released.Source);
        Assert.Equal(first.Note, released.Note);
    }

    [Fact]
    public void RefusesStalePartialOrRedundantChanges()
    {
        var first = Record(Published(), 0);
        var actor = first.Actor;
        var assign = new DecisionChange("assign", actor, DateOnly.FromDateTime(_now));
        var owned = first.Change(assign, 1, actor, _now);
        var done = owned.Change(new("close", null, null), 2, actor, _now);
        Assert.Throws<Rejection>(() => first.Change(new("assign", actor, null), 1, actor, _now));
        Assert.Throws<Rejection>(() => first.Change(new("release", null, null), 1, actor, _now));
        Assert.Throws<Rejection>(() => first.Change(new("reopen", null, null), 1, actor, _now));
        Assert.Throws<Rejection>(() => owned.Change(new("close", null, null), 1, actor, _now));
        Assert.Throws<Rejection>(() => owned.Change(assign, 2, actor, _now));
        Assert.Throws<Rejection>(() => done.Change(assign, 3, actor, _now));
        Assert.Throws<Rejection>(() => done.Change(new("reopen", actor, null), 3, actor, _now));
    }

    [Fact]
    public void OriginalAndCorrectionKeepIndependentAnchorsEvenWhenLabelsMatch()
    {
        var edition = Published();
        var correction = edition with
        {
            Id = new(Guid.NewGuid()),
            Previous = edition.Id
        };
        var first = Record(edition, 0);
        var second = Record(correction, 1);
        Assert.NotEqual(first.Source.Edition, second.Source.Edition);
        Assert.Equal(edition.Id, correction.Previous);
        Assert.Equal("Investigate", first.Note);
        Assert.Equal(0m, edition.Readings.Single().Data.Points[first.Source.Point].Value);
        Assert.True(correction.Readings.Single().Data.Points[second.Source.Point].Gap);
        Assert.Throws<Rejection>(() => first.Source.RequireReading(correction, _now));
        Assert.Null(edition.Reason);
    }

    [Fact]
    public void RejectsUnknownRowsMissingWidgetsUnsafeNotesAndInvisibleEditions()
    {
        var edition = Published();
        Assert.Throws<Rejection>(() => Record(edition, -1));
        Assert.Throws<Rejection>(() => Record(edition, 2));
        Assert.Throws<Rejection>(() => Record(edition, 0, "  "));
        Assert.Throws<Rejection>(() => Record(edition, 0, new string('x', 1001)));
        Assert.Throws<Rejection>(() => Record(edition.Withdraw(), 0));
        Assert.Throws<Rejection>(() => Record(edition with { Status = "draft" }, 0));
        Assert.Throws<Rejection>(() => Record(edition with { ExpiresAt = _now }, 0));
        var absent = new ReportAnchor(edition.Id, new(Guid.NewGuid()), 0);
        Assert.Throws<Rejection>(() => absent.RequireReading(edition, _now));
    }

    private static ReportDecision Record(ReportEdition edition, int point, string note = " Investigate ") =>
        ReportDecision.Record(new(Guid.NewGuid()), new(Guid.NewGuid()),
            new(edition.Id, edition.Readings.Single().Widget, point), edition, note, null,
            new(Guid.NewGuid()), _now);

    private static ReportEdition Published()
    {
        var day = new DateOnly(2028, 2, 28);
        var filters = ImmutableDictionary<string, string>.Empty;
        var query = new MetricQuery(day, day.AddDays(2), "day", null, filters);
        var series = new Series(new("volume"), 1, "orders", 0, day, query.To, "UTC", "day",
            filters, [new("2028-02-28", null, 0), new("2028-02-29", null, null, Gap: true)], null,
            false, null);
        var reading = new ReportReading(new(Guid.NewGuid()), "Orders", new(Guid.NewGuid()),
            new(0, 0, 4, 5), series);
        return new(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()), 3, "Overview",
            _now.AddDays(-1), _now.AddDays(1), true, 2, "published", _now, null, query, [reading]);
    }

    private static readonly DateTime _now = new(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
}

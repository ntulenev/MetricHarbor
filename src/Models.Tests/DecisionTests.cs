using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class DecisionTests
{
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
        Assert.Throws<Rejection>(() => first.Source.RequireReading(correction, Now));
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
        Assert.Throws<Rejection>(() => Record(edition with { ExpiresAt = Now }, 0));
        var absent = new ReportAnchor(edition.Id, new(Guid.NewGuid()), 0);
        Assert.Throws<Rejection>(() => absent.RequireReading(edition, Now));
    }

    private static ReportDecision Record(ReportEdition edition, int point, string note = " Investigate ") =>
        ReportDecision.Record(new(Guid.NewGuid()), new(Guid.NewGuid()),
            new(edition.Id, edition.Readings.Single().Widget, point), edition, note, null,
            new(Guid.NewGuid()), Now);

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
            Now.AddDays(-1), Now.AddDays(1), true, 2, "published", Now, null, query, [reading]);
    }

    private static readonly DateTime Now = new(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
}

using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class ReportTests
{
    [Fact]
    public void FullCatalogKeepsTiedEntriesStableAcrossPagesAndFiltersBeforePaging()
    {
        const int Capacity = 200;
        const int PageSize = 20;
        var template = new ReportEntry(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            "Volume", "Orders", "East", 1, DateTime.UtcNow, new(2028, 2, 1), new(2028, 3, 1),
            "published", false, null, ImmutableDictionary<string, ImmutableArray<string>>.Empty, null);
        var entries = Enumerable.Range(0, Capacity).Select(_ => template with
        {
            Id = new(Guid.NewGuid())
        }).ToArray();
        var search = new ReportSearch();
        var full = search.Select(entries, (0, Capacity));
        Assert.Equal(Capacity, full.Total);
        Assert.Null(full.NextCursor);
        var seen = new List<EditionId>();
        for (var cursor = 0; cursor < Capacity; cursor += PageSize)
        {
            Array.Reverse(entries);
            var page = search.Select(entries, (cursor, PageSize));
            Assert.Equal(full.Inventory, page.Inventory);
            Assert.Equal(PageSize, page.Items.Length);
            Assert.Equal(cursor + PageSize < Capacity ? cursor + PageSize : (int?)null, page.NextCursor);
            seen.AddRange(page.Items.Select(entry => entry.Id));
        }
        Assert.Equal(Capacity, seen.Distinct().Count());
        Assert.Equal(full.Items.Select(entry => entry.Id), seen);
        var exact = new ReportSearch(seen[^1].ToString()).Select(entries, (0, PageSize));
        Assert.Equal(seen[^1], Assert.Single(exact.Items).Id);
        Assert.Null(exact.NextCursor);
        Assert.Empty(new ReportSearch("Missing report").Select(entries, (0, PageSize)).Items);
    }

    [Fact]
    public void CatalogUsesStablePagesAndOverlappingPeriods()
    {
        var item = new ReportEntry(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            "Volume", "Orders", "East", 1, DateTime.UtcNow, new(2028, 2, 1), new(2028, 3, 1),
            "published", false, null, ImmutableDictionary<string, ImmutableArray<string>>.Empty, null);
        var revision = item with
        {
            Id = new(Guid.NewGuid()),
            Previous = item.Id
        };
        var first = new ReportSearch().Select([item, revision], (0, 1));
        var last = new ReportSearch().Select([revision, item], (1, 1));
        Assert.Equal(2, first.Total);
        Assert.Equal(first.Inventory, last.Inventory);
        Assert.NotEqual(first.Inventory, new ReportSearch().Select([item, item with
        {
            Id = new(Guid.NewGuid())
        }], (0, 1)).Inventory);
        Assert.Equal(1, first.NextCursor);
        Assert.Null(last.NextCursor);
        Assert.NotEqual(first.Items.Single().Id, last.Items.Single().Id);
        var search = new ReportSearch("VoLu", item.Dashboard, item.Page, "East", new(2028, 2, 29),
            item.To, "published", false, true);
        Assert.Equal(revision, search.Select([item, revision], (0, 10)).Items.Single());
        Assert.Empty((search with
        {
            From = item.To,
            To = null
        }).Select([revision], (0, 10)).Items);
        Assert.Empty((search with
        {
            From = null,
            To = item.From
        }).Select([revision], (0, 10)).Items);
        Assert.Throws<Rejection>(() => new ReportSearch(Page: item.Page).Select([], (0, 10)));
        Assert.Throws<Rejection>(() => new ReportSearch(From: item.To, To: item.To).Select([], (0, 1)));
    }

    [Fact]
    public void ShortReferencesAreDisambiguatedAcrossPagesOfTheSameSearch()
    {
        var first = new ReportEntry(new(Guid.Parse("abcdef01-0000-4000-8000-000000000001")),
            new(Guid.NewGuid()), new(Guid.NewGuid()), "Orders", "Board", null, 1, DateTime.UtcNow,
            new(2028, 2, 1), new(2028, 3, 1), "published", false, null,
            ImmutableDictionary<string, ImmutableArray<string>>.Empty, null);
        var second = first with
        {
            Id = new(Guid.Parse("abcdef01-0000-4000-8000-000000000002")),
            Title = "Deliveries"
        };
        var search = new ReportSearch();
        Assert.True(search.Select([first, second], (0, 1)).Items.Single().UseFullId);
        Assert.True(search.Select([first, second], (1, 1)).Items.Single().UseFullId);
        var filtered = new ReportSearch(Text: "Orders").Select([first, second], (0, 1));
        Assert.False(filtered.Items.Single().UseFullId);
        Assert.Equal(search.Select([first], (0, 1)).Inventory, filtered.Inventory);
    }

    [Fact]
    public void CatalogFindsEachSelectedValueAndKeepsTheNewestDashboardNameAcrossPages()
    {
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty.Add("store", "Central"),
            AnyOf: ImmutableDictionary<string, ImmutableArray<string>>.Empty.Add("areas", ["West", "East"]));
        var entry = new ReportEntry(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            "Volume", "Orders", null, 1, DateTime.UtcNow, query.From, query.To, "published", false,
            null, ReportEntry.PageFilters(query), ImmutableDictionary<string, string>.Empty.Add("areas", "Zones"));
        var latest = entry with
        {
            Id = new(Guid.NewGuid()),
            Page = new(Guid.NewGuid()),
            DashboardName = "Shipping",
            CapturedAt = entry.CapturedAt.AddSeconds(1),
            Filters = entry.Filters.Clear(),
            SelectionLabels = null
        };
        foreach (var term in new[] { "central", "WEST", "east", "Zones", "Orders" })
        {
            var result = new ReportSearch(term).Select([entry, latest], (0, 10));
            Assert.Equal(entry, Assert.Single(result.Items));
            Assert.All(result.Sources, source => Assert.Equal("Shipping", source.DashboardName));
        }
        Assert.Empty(new ReportSearch("South").Select([entry, latest], (0, 10)).Items);
    }

    [Fact]
    public void PresentationBelongsToTheCapturedPageAndExcludesLaterEdits()
    {
        var widget = new Widget(new(Guid.NewGuid()), "bar", "Orders", new(Guid.NewGuid()), 1,
            new(0, 0, 6, 5), "day", Color: "#336699", Tab: "North", Caption: "Orders shipped");
        var second = widget with
        {
            Id = new(Guid.NewGuid()),
            Tab = "South"
        };
        var section = new Section(new(Guid.NewGuid()), "Volume", [widget, second],
            Visibility: "collapsed", Panel: new("Regions", "North"));
        var page = new DashboardPage(new(Guid.NewGuid()), "Summary", [section], Compact: true);
        var captured = ReportPresentation.From(page, widget);
        Assert.Equal("bar", captured.Type);
        Assert.True(captured.Compact && captured.Collapsed);
        Assert.Equal("North", captured.Panel!.DefaultTab);
        Assert.Equal(widget.Caption, captured.Caption);
        var edited = widget with
        {
            Color = "#449955"
        };
        Assert.Throws<Rejection>(() => ReportPresentation.From(page, edited));
        Assert.Equal("#336699", captured.Color);
    }

    [Fact]
    public void CaptureChecksTheWholePageAndEveryRequestedDimension()
    {
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty);
        var widget = new Widget(new(Guid.NewGuid()), "kpi", "Orders", new(Guid.NewGuid()), 1,
            new(0, 0, 4, 3), "total");
        var section = new Section(new(Guid.NewGuid()), "Review", [widget]);
        var page = new DashboardPage(new(Guid.NewGuid()), "Overview", [section]);
        Assert.Equal(widget, Assert.Single(ReportEdition.Select(page, query)));
        Assert.Throws<Rejection>(() => ReportEdition.Select(page, query with
        {
            Filters = query.Filters.Add(Guid.NewGuid().ToString(), "North")
        }));
        Assert.Throws<Rejection>(() => ReportEdition.Select(page with
        {
            Sections = [section with { Widgets = [widget, widget with { Type = "table" }] }]
        }, query));
        Assert.Throws<Rejection>(() => ReportEdition.Select(page with
        {
            Sections = [section with { Widgets = [.. Enumerable.Repeat(widget, 17)] }]
        }, query));
    }

    [Fact]
    public void IncompleteApprovalIsExplicitAndWithdrawalKeepsTheOriginalImmutable()
    {
        var now = new DateTime(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null,
            ImmutableDictionary<string, string>.Empty);
        var draft = new ReportEdition(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            3, "Summary", now, now.AddDays(1), true, 1, "draft", null, null, query, []);
        Assert.Throws<Rejection>(() => draft.Approve("   ", now));
        Assert.Throws<Rejection>(() => draft.Approve("Delayed", now.AddDays(1)));
        var approved = draft.Approve(" Delayed ", now);
        Assert.Equal("Delayed", approved.Reason);
        Assert.Equal("draft", draft.Status);
        Assert.Equal("published", approved.Status);
        var withdrawn = approved.Withdraw();
        Assert.Equal("withdrawn", withdrawn.Status);
        Assert.Equal(3, withdrawn.Revision);
        Assert.Throws<Rejection>(() => withdrawn.Withdraw());
        Assert.Throws<Rejection>(() => withdrawn.Approve("Reopen", now));
    }

    [Fact]
    public void ReplaysAcceptOnlyAnEquivalentValidSelection()
    {
        var now = new DateTime(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var filters = ImmutableDictionary<string, string>.Empty;
        var choices = ImmutableDictionary<string, ImmutableArray<string>>.Empty;
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null, filters,
            AnyOf: choices.Add("region", ["West", "East"]));
        var draft = new ReportEdition(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            3, "Summary", now, now.AddDays(1), true, 1, "draft", null, null, query, []);
        void Replay(MetricQuery selection)
        {
            draft.RequireReplay(draft.Dashboard, draft.Page, draft.Publication, selection, null);
        }

        Replay(query with
        {
            AnyOf = choices.Add("region", ["East", "West", "East"])
        });
        Assert.Throws<Rejection>(() => Replay(query with { GroupBy = new("region") }));
        Assert.Throws<Rejection>(() => Replay(query with { Interval = "day" }));
        Assert.Throws<Rejection>(() => Replay(query with { Empty = true }));
        Assert.Throws<Rejection>(() => Replay(query with { Filters = filters.Add("region", "East") }));
        Assert.Throws<Rejection>(() => Replay(query with { AnyOf = choices.Add("region", ["East"]) }));
        Assert.Throws<Rejection>(() => Replay(query with { From = query.To }));
    }

    [Fact]
    public void CorrectionsRequireTheSamePublishedSourceAndSelectionOnApprovalAndRead()
    {
        var now = new DateTime(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var filters = ImmutableDictionary<string, string>.Empty.Add("region", "North");
        var query = new MetricQuery(new(2028, 2, 1), new(2028, 3, 1), "total", null, filters);
        var draft = new ReportEdition(new(Guid.NewGuid()), new(Guid.NewGuid()), new(Guid.NewGuid()),
            3, "Summary", now.AddHours(-1), now.AddDays(1), false, 1, "draft", null, null, query, []);
        var original = draft.Approve(null, now);
        var correction = draft with
        {
            Id = new(Guid.NewGuid()),
            CapturedAt = now,
            Previous = original.Id
        };
        Assert.Null(original.CanCompareOriginal(null, now));
        Assert.True(correction.CanCompareOriginal(original, now));
        var approved = correction.Approve(null, now, original);
        Assert.Equal("published", approved.Status);
        Assert.False(approved.CanCompareOriginal(null, now));
        Assert.Equal(original.Id, approved.Previous);

        void Refuse(ReportEdition? candidate)
        {
            Assert.False(correction.CanCompareOriginal(candidate, now));
            Assert.Throws<Rejection>(() => correction.Approve(null, now, candidate));
        }

        Refuse(null);
        Refuse(draft);
        Refuse(original.Withdraw());
        Refuse(original with
        {
            ExpiresAt = now
        });
        Refuse(original with
        {
            CapturedAt = now.AddSeconds(1)
        });
        Refuse(original with
        {
            Dashboard = new(Guid.NewGuid())
        });
        Refuse(original with
        {
            Page = new(Guid.NewGuid())
        });
        Refuse(original with
        {
            Publication = original.Publication + 1
        });
        Refuse(original with
        {
            Id = new(Guid.NewGuid())
        });
        Refuse(original with
        {
            ViewName = "Other view"
        });
        Refuse(original with
        {
            Selection = query with
            {
                From = query.From.AddDays(1)
            }
        });
        Refuse(original with
        {
            Selection = query with
            {
                Filters = filters.SetItem("region", "South")
            }
        });
        var equivalent = query with
        {
            Filters = filters.Clear(),
            AnyOf = ImmutableDictionary<string, ImmutableArray<string>>.Empty.Add("region", ["North"])
        };
        Assert.True(correction.CanCompareOriginal(original with
        {
            Selection = equivalent
        }, now));
    }

    [Fact]
    public void LegacyGroupingRequiresTheSamePublicationAndPage()
    {
        var day = new DateOnly(2028, 2, 29);
        var filters = ImmutableDictionary<string, string>.Empty;
        var query = new MetricQuery(day, day.AddDays(1), "total", null, filters);
        var widget = new Widget(new(Guid.NewGuid()), "bar", "Sales", new(Guid.NewGuid()), 1,
            new(0, 0, 4, 5), "total", new("region"));
        var page = new DashboardPage(new(Guid.NewGuid()), "Sales",
            [new Section(new(Guid.NewGuid()), "Daily", [widget])]);
        var data = new Series(new("orders"), 1, "orders", 0, day, query.To, "UTC", "total",
            filters, [new(null, null, 2)], null, false, null);
        var now = new DateTime(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var captured = new ReportEdition(new(Guid.NewGuid()), new(Guid.NewGuid()), page.Id, 3,
            "Sales", now, now.AddDays(1), false, 1, "draft", null, null, query,
            [new(widget.Id, widget.Title, widget.MetricId, widget.Layout, data)]);
        var resolved = captured.ResolveReadings(page, 3).Single();
        Assert.True(resolved.Grouped);
        Assert.Equal(widget.GroupBy, resolved.Calculation!.GroupBy);
        Assert.Null(resolved.Calculation.Aggregation);
        Assert.Null(captured.ResolveReadings(page, 4).Single().Calculation);
        Assert.Null(captured.ResolveReadings(page, 4).Single().Grouped);
        Assert.Null(captured.ResolveReadings(page with
        {
            Id = new(Guid.NewGuid())
        }, 3).Single().Grouped);
        Assert.Null(captured.Readings.Single().Grouped);
    }

    [Theory]
    [InlineData("rolling7")]
    [InlineData("rolling30")]
    [InlineData("rolling90")]
    [InlineData("cumulative")]
    public void CapturedAnalysisAndCalendarRemainPinnedAcrossPublications(string mode)
    {
        var day = new DateOnly(2028, 2, 29);
        var filters = ImmutableDictionary<string, string>.Empty;
        var query = new MetricQuery(day, day.AddDays(1), "total", null, filters);
        var analysis = new TimeAnalysis(mode, Weekdays: [1, 2], Holidays: [day.AddDays(-1)]);
        var widget = new Widget(new(Guid.NewGuid()), "line", "Sales", new(Guid.NewGuid()), 1,
            new(0, 0, 4, 5), "day", new("region"), Analysis: analysis);
        var page = new DashboardPage(new(Guid.NewGuid()), "Sales",
            [new Section(new(Guid.NewGuid()), "Daily", [widget with { Analysis = null }])]);
        var data = new Series(new("orders"), 1, "orders", 0, day, query.To, "UTC", "day",
            filters, [new("2028-02-29", "North", 2)], null, false, null);
        var now = new DateTime(2028, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var captured = new ReportEdition(new(Guid.NewGuid()), new(Guid.NewGuid()), page.Id, 3,
            "Sales", now, now.AddDays(1), false, 1, "draft", null, null, query,
            [new(widget.Id, widget.Title, widget.MetricId, widget.Layout, data, true,
                ReportCalculation.From(widget, "sum"))]);
        var reading = captured.ResolveReadings(page, 4).Single();
        Assert.Equal(analysis, reading.Calculation!.Analysis);
        Assert.Equal(widget.GroupBy, reading.Calculation.GroupBy);
        Assert.Equal("sum", reading.Calculation.Aggregation);
        Assert.Null(reading.Presentation);
    }

    [Fact]
    public void GroupedCalendarGapsRemainDistinctFromMeasuredNullGroupsAndNullMeasurements()
    {
        var from = new DateOnly(2028, 2, 28);
        var filters = ImmutableDictionary<string, string>.Empty;
        var query = new MetricQuery(from, from.AddDays(2), "day", new("region"), filters);
        var data = new Series(new("orders"), 1, "orders", 0, from, query.To, "UTC", "day",
            filters, [new("2028-02-28", null, null), new("2028-02-28", "", 0)], null, false, null);
        var row = new ReportReading(new(Guid.NewGuid()), "Daily", new(Guid.NewGuid()),
            new(0, 0, 4, 5), data, true);
        var points = row.WithGaps(query).WithGaps(query).Data.Points;
        Assert.Equal(3, points.Length);
        Assert.False(points[0].Gap);
        Assert.False(points[1].Gap);
        Assert.True(points[2].Gap);
        Assert.Equal("2028-02-29", points[2].Date);
        Assert.Null(points[2].Group);
        Assert.Null(points[2].Value);
    }

    [Fact]
    public void MissingDaysRequireReviewWhileZeroAndCalendarExclusionsDoNot()
    {
        var from = new DateOnly(2028, 2, 28);
        var filters = ImmutableDictionary<string, string>.Empty;
        var query = new MetricQuery(from, from.AddDays(2), "day", null, filters);
        var data = new Series(new("orders"), 1, "orders", 0, from, query.To, "UTC", "day",
            filters, [new("2028-02-28", null, 0)], null, false, null);
        var row = new ReportReading(new(Guid.NewGuid()), "Daily", new(Guid.NewGuid()), new(0, 0, 4, 5), data);
        var partial = row with
        {
            Data = data with
            {
                Points = [data.Points[0] with { MissingSummand = true }]
            }
        };
        Assert.True(partial.RequiresReview());
        var previous = PeriodComparison.Between(data, partial.Data);
        Assert.True((row with
        {
            Data = data with
            {
                Previous = previous
            }
        }).RequiresReview());
        Assert.True((row with
        {
            Data = PeriodComparison.ByGroup(data, partial.Data)
        }).RequiresReview());
        Assert.True((row with
        {
            Data = data with
            {
                Sparkline = partial.Data.Points
            }
        }).RequiresReview());
        Assert.False(row.RequiresReview());
        var filled = row.WithGaps(query);
        Assert.True(filled.RequiresReview());
        Assert.Equal(0m, filled.Data.Points[0].Value);
        Assert.Equal("2028-02-29", filled.Data.Points[1].Date);
        Assert.Null(filled.Data.Points[1].Value);
        Assert.False(row.WithGaps(query with
        {
            Holidays = [from.AddDays(1)]
        }).RequiresReview());
        Assert.True((row with
        {
            Data = data with
            {
                Stale = true
            }
        })
            .WithGaps(query with
            {
                Holidays = [from.AddDays(1)]
            }).RequiresReview());
    }
}

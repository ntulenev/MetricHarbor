using System.Collections.Immutable;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Rebinds the project catalog and its published dashboards in a single transaction.
/// </summary>
public sealed class SourceSwitcher : ISourceSwitcher
{
    /// <summary>
    /// Connects the three repositories sharing the current project lock.
    /// </summary>
    /// <param name="data">
    /// Dataset definitions.
    /// </param>
    /// <param name="catalog">
    /// Versioned calculations.
    /// </param>
    /// <param name="boards">
    /// Dashboard snapshots.
    /// </param>
    /// <param name="clock">
    /// UTC publication time.
    /// </param>
    /// <param name="reviews">
    /// Review approvals affected by changes to the project.
    /// </param>
    public SourceSwitcher(IDataStore data, ICatalog catalog, IBoardStore boards, IClock clock,
        IReviewGuard reviews)
    {
        _reviews = reviews;
        _data = data;
        _catalog = catalog;
        _boards = boards;
        _clock = clock;
    }

    /// <inheritdoc/>
    public async Task SwitchAsync(ProjectId project, SourcePair pair, UserId publisher)
    {
        var target = await _data.GetAsync(project, pair.Next);
        var all = await _catalog.ListAsync(project, false);
        var now = _clock.Now;
        var changes = all.GroupBy(m => m.Id).Select(g => g.OrderByDescending(m => m.Version).First())
            .Where(m => m.Schema.Id == pair.Previous).ToDictionary(m => m.Id);
        if (changes.Count == 0)
            throw new Rejection("dependency");
        foreach (var m in changes.Values)
            await _catalog.SaveAsync(new(m.Id, m.Key, m.Name, m.Description, m.Owner, target,
                m.ValueField, m.Aggregation, m.Unit, m.Precision, m.Dimensions, m.Version + 1,
                m.FreshnessHours, m.Goal, m.DenominatorField, m.Category, m.WeightField, m.Condition));
        var next = await _catalog.ListAsync(project, false);
        var drafts = await _boards.ListAsync(project, false);
        var live = await _boards.ListAsync(project, true);
        bool UsesSource(Widget widget)
        {
            return all.Any(m => m.Id == widget.MetricId &&
                m.Version == widget.MetricVersion && m.Schema.Id == pair.Previous);
        }
        foreach (var draft in drafts.Where(d => d.Readings().Any(UsesSource)))
        {
            if (!live.Any(b => b.Id == draft.Id && b.Revision == draft.Revision))
                throw new Rejection("stale_revision");
            if (draft.Readings().Any(w => UsesSource(w) && !changes.ContainsKey(w.MetricId)))
                throw new Rejection("dependency");
        }
        foreach (var board in live)
        {
            if (!board.Readings().Any(w => changes.ContainsKey(w.MetricId)))
                continue;
            if (drafts.Single(d => d.Id == board.Id).Revision != board.Revision)
                throw new Rejection("stale_revision");
            var design = board.Design with
            {
                Pages = [.. board.Design.Pages.Select(page => page with
                {
                    Sections = [.. page.Sections.Select(section => section with
                    {
                        Widgets = [.. section.Widgets.Select(w => Bind(w, changes, target))]
                    })]
                })]
            };
            var draft = board.Advance(board.Revision, design, next, now);
            var published = draft.Advance(draft.Revision, null, next, now);
            const int DEFAULT_DAYS = 30;
            var until = DateOnly.FromDateTime(now).AddDays(1);
            var range = new MetricQuery(design.From ?? until.AddDays(-DEFAULT_DAYS), design.To ?? until,
                "total", null, ImmutableDictionary<string, string>.Empty);
            foreach (var widget in published.Readings())
            {
                var m = next.Single(m => m.Id == widget.MetricId && m.Version == widget.MetricVersion);
                await _catalog.QueryAsync(m, widget.Bind(m, range), now);
            }
            await _boards.SaveAsync(draft);
            await _boards.SaveAsync(published);
            await _boards.RecordPublisherAsync(published, publisher);
        }
        await _reviews.InvalidateAsync(project, publisher.ToString(), "workspace");
    }

    private static Widget Bind(Widget widget, Dictionary<MetricId, MetricDefinition> changes, Dataset target)
    {
        if (widget.RightAxis is { } axis && changes.TryGetValue(axis.MetricId, out var right))
        {
            if (right.Version != axis.MetricVersion)
                throw new Rejection("dependency");
            widget = widget with
            {
                RightAxis = axis with
                {
                    MetricVersion = right.Version + 1
                }
            };
        }
        if (!changes.TryGetValue(widget.MetricId, out var metric))
            return widget;
        if (widget.MetricVersion != metric.Version)
            throw new Rejection("dependency");
        FieldId? Resolve(FieldId? id)
        {
            if (id == null)
                return null;
            var field = metric.Schema.Fields.Single(f => f.Id == id);
            return target.Fields.SingleOrDefault(f => f.Key == field.Key && f.Type == field.Type)?.Id
                ?? throw new Rejection("invalid_dimension");
        }
        return widget with
        {
            MetricVersion = metric.Version + 1,
            FilterField = Resolve(widget.FilterField),
            Filters = widget.Filters is { } filters ? [.. filters.Select(field => Resolve(field)!)] : null,
            LocalField = Resolve(widget.LocalField)
        };
    }

    private readonly IReviewGuard _reviews;
    private readonly IDataStore _data;
    private readonly ICatalog _catalog;
    private readonly IBoardStore _boards;
    private readonly IClock _clock;
}

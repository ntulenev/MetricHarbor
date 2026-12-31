using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// A portable projection of an approved publication with no project-specific bindings.
/// </summary>
/// <param name="Id">
/// Independent identity assigned on export.
/// </param>
/// <param name="Name">
/// Dashboard label.
/// </param>
/// <param name="Metrics">
/// Required calculations and dimensions.
/// </param>
/// <param name="Pages">
/// Portable layout in page order.
/// </param>
/// <param name="Start">
/// Zero-based start page.
/// </param>
/// <param name="From">
/// Optional default period start.
/// </param>
/// <param name="To">
/// Optional exclusive end.
/// </param>
public sealed record DashboardTemplate(TemplateId Id, string Name, ImmutableArray<TemplateMetric> Metrics,
    ImmutableArray<TemplatePage> Pages, int Start, DateOnly? From, DateOnly? To)
{
    /// <summary>
    /// Exports only explicitly reusable parts of a published design.
    /// </summary>
    /// <param name="board">
    /// Approved dashboard publication.
    /// </param>
    /// <param name="catalog">
    /// Pinned definitions in the source project.
    /// </param>
    /// <returns>
    /// Layout with references expressed as slots and field codes.
    /// </returns>
    public static DashboardTemplate Capture(Dashboard board, IReadOnlyList<MetricDefinition> catalog)
    {
        if (board.PublishedAt == null)
            throw new Rejection("invalid_dashboard");
        var design = board.Design;
        var pages = design.Pages.Select((p, index) => (p.Id, index)).ToDictionary(x => x.Id, x => x.index);
        var pins = board.Readings().GroupBy(w => (w.MetricId, w.MetricVersion)).ToArray();
        var slots = new Dictionary<(MetricId, int), int>();
        var requirements = ImmutableArray.CreateBuilder<TemplateMetric>();
        var fields = new Dictionary<(int, FieldId), FieldKey>();
        foreach (var group in pins)
        {
            var metric = catalog.Single(m => (m.Id, m.Version) == group.Key);
            var slot = slots.Count;
            slots.Add(group.Key, slot);
            var dimensions = ImmutableArray.CreateBuilder<TemplateField>();
            foreach (var field in metric.Schema.Fields)
            {
                if (!group.Any(w => w.LinkedFields().Contains(field.Id) || w.LocalField == field.Id ||
                    w.GroupBy == field.Key))
                    continue;
                fields.Add((slot, field.Id), field.Key);
                dimensions.Add(new(field.Key, Portable(field.Name), field.Type));
            }
            requirements.Add(new(metric.Key, Portable(metric.Name), Portable(metric.Unit), metric.Aggregation,
                metric.Schema.Grain, group.Any(w => w.ShowGoal) ? metric.Goal : null,
                dimensions.ToImmutable()));
        }
        var indexes = board.Widgets.Select((w, index) => (w.Id, index)).ToDictionary(x => x.Id, x => x.index);
        string? Text(string? value)
        {
            return value == null ? null : Portable(value);
        }

        ChartPanel? Panel(ChartPanel? panel)
        {
            return panel == null ? null :
                    new(Portable(panel.Title), Portable(panel.DefaultTab), Text(panel.Help), panel.Mode,
                        panel.Totals);
        }

        TemplateWidget Copy(Widget w)
        {
            var slot = slots[(w.MetricId, w.MetricVersion)];
            FieldKey? Field(FieldId? id)
            {
                return id == null ? null : fields[(slot, id)];
            }

            var internalLink = w.Detail?.Dashboard == board.Id;
            return new(slot, w.Type, Portable(w.Title), w.Layout, w.Interval, w.GroupBy,
                Field(w.FilterField), Field(w.LocalField), w.From, w.To, Palette(w.Color), w.ShowGoal,
                w.ComparePrevious, w.Ranking, internalLink ? pages[w.Detail!.Page] : null,
                w.Detail != null && !internalLink,
                w.RightAxis is { } right ? slots[(right.MetricId, right.MetricVersion)] : null,
                Text(w.Tab), w.Filters is { } extra ? [.. extra.Select(id => Field(id)!)] : null,
                w.Featured, Text(w.Caption), w.Record == null ? null : indexes[w.Record],
                w.Columns is { } headers ? [.. headers.Select(Portable)] : null, w.WholeMonths, w.Analysis,
                w.EmptyDisplay);
        }
        var layout = design.Pages.Select(page => new TemplatePage(Portable(page.Name),
            [.. page.Sections.Select(section => new TemplateSection(Portable(section.Name),
                [.. section.Widgets.Select(Copy)], section.Visibility, Panel(section.Panel), section.Year))],
            page.Tables, page.Compact, Text(page.Subtitle), page.SyncFilters));
        return new(new(Guid.NewGuid()), Portable(design.Name), requirements.ToImmutable(), [.. layout],
            design.Start == null ? 0 : pages[design.Start], design.From, design.To);
    }

    private static string? Palette(string? color) =>
        color != null && System.Text.RegularExpressions.Regex.IsMatch(color, "^#[a-fA-F0-9]{6}$")
            ? color : null;

    private static string Portable(string text)
    {
        if (text.Contains("://", StringComparison.Ordinal) || text.Contains('@') ||
            text.Contains("view=public", StringComparison.OrdinalIgnoreCase) ||
            System.Text.RegularExpressions.Regex.IsMatch(text, GUID_PATTERN))
            throw new Rejection("invalid_label");
        return Label.Require(text);
    }

    private const string GUID_PATTERN = @"(?i)[a-f0-9]{8}(?:-?[a-f0-9]{4}){3}-?[a-f0-9]{12}";
}

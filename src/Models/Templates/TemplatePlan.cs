using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Combines a reusable layout with explicit selections in the destination project.
/// </summary>
/// <param name="Template">
/// Layout without live references.
/// </param>
/// <param name="Name">
/// New dashboard title.
/// </param>
/// <param name="Bindings">
/// Destination metrics in requirement order.
/// </param>
/// <param name="Widgets">
/// Local values and external links in widget order.
/// </param>
public sealed record TemplatePlan(DashboardTemplate Template, string Name,
    ImmutableArray<MetricBinding> Bindings, ImmutableArray<WidgetBinding> Widgets)
{
    /// <summary>
    /// Checks the plan shape before accessing any destination data.
    /// </summary>
    public void Validate()
    {
        if (Template?.Id == null || Template.Metrics.IsDefaultOrEmpty || Template.Pages.IsDefaultOrEmpty ||
            Template.Start < 0 || Template.Start >= Template.Pages.Length || Bindings.IsDefaultOrEmpty ||
            Bindings.Length != Template.Metrics.Length || Widgets.IsDefaultOrEmpty ||
            Bindings.Any(b => b?.Id == null || b.Version < 1) || Widgets.Any(w => w == null) ||
            Template.Metrics.Any(m => m == null) || Template.Pages.Any(p => p == null ||
                p.Sections.IsDefault || p.Sections.Any(s => s == null || s.Widgets.IsDefault ||
                    s.Widgets.Any(w => w == null))))
            throw new Rejection("invalid_dashboard");
        Label.Require(Name);
    }

    /// <summary>
    /// Rebuilds all layout identities and resolves only explicitly chosen local definitions.
    /// </summary>
    /// <param name="project">
    /// Destination project.
    /// </param>
    /// <param name="catalog">
    /// Definitions resolved within the destination project.
    /// </param>
    /// <returns>
    /// An independent, unpublished dashboard.
    /// </returns>
    public Dashboard Bind(ProjectId project, IReadOnlyList<MetricDefinition> catalog)
    {
        Validate();
        var definitions = catalog.Where(m => m.Schema.ProjectId == project)
            .ToDictionary(m => (m.Id, m.Version));
        var fields = Bindings.Select((b, i) => Template.Metrics[i].Resolve(b,
            definitions.GetValueOrDefault((b.Id, b.Version)) ?? throw new Rejection("unknown_metric")))
            .ToArray();
        var board = new DashboardId(Guid.NewGuid());
        var ids = Template.Pages.Select(_ => new PageId(Guid.NewGuid())).ToArray();
        var widgetIds = Widgets.Select(_ => new WidgetId(Guid.NewGuid())).ToArray();
        var position = 0;
        Widget Map(TemplateWidget w)
        {
            if (w.Metric < 0 || w.Metric >= Bindings.Length || position >= Widgets.Length)
                throw new Rejection("invalid_widget");
            var metric = Bindings[w.Metric];
            var choice = Widgets[position++];
            Field? Local(FieldKey? code)
            {
                return code == null ? null :
                fields[w.Metric].GetValueOrDefault(code) ?? throw new Rejection("invalid_dimension");
            }

            var local = Local(w.Local);
            if (local == null ? choice.LocalValue != null : string.IsNullOrEmpty(choice.LocalValue) ||
                !local.Allows(choice.LocalValue))
                throw new Rejection("invalid_dimension");
            var detail = choice.Detail;
            if (w.External != (detail != null))
                throw new Rejection("invalid_widget");
            if (w.DetailPage is int page)
            {
                if (w.External || page < 0 || page >= ids.Length)
                    throw new Rejection("invalid_page");
                detail = new(board, ids[page]);
            }
            AxisBinding? axis = null;
            if (w.RightMetric is { } index)
            {
                if (index < 0 || index >= Bindings.Length)
                    throw new Rejection("invalid_widget");
                var pin = Bindings[index];
                axis = new(new(Guid.NewGuid()), pin.Id, pin.Version);
            }
            if (w.Record is int slot && (slot < 0 || slot >= widgetIds.Length))
                throw new Rejection("invalid_widget");
            return new(widgetIds[position - 1], w.Type, w.Title, metric.Id, metric.Version, w.Layout,
                w.Interval, Local(w.GroupBy)?.Key, Local(w.Filter)?.Id, local?.Id, choice.LocalValue,
                w.From, w.To, w.Color, w.ShowGoal, w.ComparePrevious, detail, w.Ranking,
                RightAxis: axis, Tab: w.Tab,
                Filters: w.Filters is { } extra ? [.. extra.Select(key => Local(key)?.Id ??
                    throw new Rejection("invalid_dimension"))] : null,
                Featured: w.Featured, Caption: w.Caption, Record: w.Record is int i ? widgetIds[i] : null,
                Columns: w.Columns, WholeMonths: w.WholeMonths, Analysis: w.Analysis,
                EmptyDisplay: w.EmptyDisplay);
        }
        var pages = Template.Pages.Select((page, i) => new DashboardPage(ids[i], page.Name,
            [.. page.Sections.Select(s => new Section(new(Guid.NewGuid()), s.Name,
                [.. s.Widgets.Select(Map)], Visibility: s.Visibility, Panel: s.Panel, Year: s.Year))],
            page.Tables, page.Compact, page.Subtitle, page.SyncFilters)).ToImmutableArray();
        if (position != Widgets.Length)
            throw new Rejection("invalid_widget");
        var design = new Design(Label.Require(Name), pages, ids[Template.Start], Template.From, Template.To);
        var draft = new Dashboard(project, board, 1, design, null, Template.Id);
        draft.RequireBindings(catalog, true);
        return draft;
    }
}

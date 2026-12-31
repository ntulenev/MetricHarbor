using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Independent dashboard revision with validated layout and pinned metric identities.
/// </summary>
public sealed class Dashboard
{
    /// <summary>
    /// Reconstitutes a dashboard without mutable references.
    /// </summary>
    /// <param name="projectId">
    /// Project.
    /// </param>
    /// <param name="id">
    /// Identity.
    /// </param>
    /// <param name="revision">
    /// Version.
    /// </param>
    /// <param name="design">
    /// Saved design.
    /// </param>
    /// <param name="publishedAt">
    /// Publication instant when published.
    /// </param>
    /// <param name="template">
    /// Optional identity of a reusable layout applied in this project.
    /// </param>
    public Dashboard(ProjectId projectId, DashboardId id, long revision, Design design, DateTime? publishedAt,
        TemplateId? template = null)
    {
        if (projectId == null || id == null || revision < 1 || design.Pages.IsDefault || design.Pages.Any(p =>
            p == null) || design.Pages.Length > MAX_PAGES ||
           design.Start != null && !design.Pages.Any(p => p.Id == design.Start) ||
               design.From.HasValue != design.To.HasValue || design.To <= design.From)
            throw new Rejection("invalid_dashboard");
        Label.Require(design.Name);
        var ids = new HashSet<Guid>();
        foreach (var page in design.Pages)
        {
            Label.Require(page.Name);
            if (page.Subtitle != null)
                Label.Require(page.Subtitle);
            if (page.Tables is not (null or "hidden" or "shown") ||
                page.Id == null || !ids.Add(page.Id.Value) || page.Sections.IsDefault ||
                page.Sections.Any(s => s == null))
                throw new Rejection("invalid_page");
            foreach (var section in page.Sections)
            {
                Label.Require(section.Name);
                if (section.Id == null || !ids.Add(section.Id.Value) || section.Widgets.IsDefault ||
                    section.Widgets.Any(w => w == null || w.Layout == null) ||
                    section.Widgets.Length > MAX_SECTION_WIDGETS)
                    throw new Rejection("invalid_section");
                section.RequireContent();
                foreach (var w in section.Widgets)
                {
                    Label.Require(w.Title);
                    if (w.EmptyDisplay is not (null or "compact" or "guidance"))
                        throw new Rejection("invalid_widget");
                    if (w.Caption != null)
                        Label.Require(w.Caption);
                    if (w.Columns is { } columns && (w.Type != "table" || w.GroupBy == null ||
                        columns.IsDefault || columns.Length is < MIN_COLUMNS or > MAX_COLUMNS ||
                        columns.Select(c => Label.Require(c)).Distinct(StringComparer.OrdinalIgnoreCase)
                            .Count() != columns.Length))
                        throw new Rejection("invalid_widget");
                    if (w.Record != null && (w.Detail != null || w.Interval == "hour" ||
                        w.Type is "table" or "dualAxis" || !page.Sections.Any(s =>
                            !s.Widgets.IsDefault && s.Widgets.Any(t =>
                                t?.Id == w.Record && t.Type == "table"))))
                        throw new Rejection("invalid_widget");
                    if (w.Id == null || w.Layout == null || !ids.Add(w.Id.Value) || w.Type is not ("kpi" or
                        "line" or "bar" or "stackedBar" or "heatmap" or "dualAxis" or "table" or
                        "ring" or "shareBar" or "availability" or "quarterBar" or "labelBar") ||
                       w.Type == "kpi" && (w.GroupBy != null || w.Interval != "total") ||
                       w.From.HasValue != w.To.HasValue || w.To <= w.From)
                        throw new Rejection("invalid_widget");
                    if ((w.Type == "dualAxis") != (w.RightAxis != null))
                        throw new Rejection("invalid_widget");
                    if (w.RightAxis is { } axis && (axis.Id == null || !ids.Add(axis.Id.Value) ||
                        axis.MetricId == null || axis.MetricVersion < 1 || w.Interval == "total" ||
                        w.GroupBy != null || w.ShowGoal || w.Detail != null))
                        throw new Rejection("invalid_widget");
                    if (w.Annotations is { } events)
                    {
                        if (events.IsDefault || events.Length > EVENTS_PER_WIDGET ||
                            events.Any(e => e == null))
                            throw new Rejection("invalid_widget");
                        foreach (var item in events)
                            item.Validate(w);
                    }
                    w.Layout.Validate();
                    if (section.Widgets.Any(other => other.Id != w.Id && w.Layout.Overlaps(other.Layout)))
                        throw new Rejection("overlap");
                }
            }
        }
        ProjectId = projectId;
        Id = id;
        Revision = revision;
        Design = design;
        PublishedAt = publishedAt;
        Template = template;
        if (publishedAt != null && !Widgets.Any())
            throw new Rejection("empty_dashboard");
    }
    /// <summary>
    /// Project owning all referenced resources.
    /// </summary>
    public ProjectId ProjectId
    {
        get;
    }
    /// <summary>
    /// Dashboard identity.
    /// </summary>
    public DashboardId Id
    {
        get;
    }
    /// <summary>
    /// Template application identity retained when the draft is edited or published.
    /// </summary>
    public TemplateId? Template
    {
        get;
    }

    /// <summary>
    /// Optimistic edit version.
    /// </summary>
    public long Revision
    {
        get;
    }
    /// <summary>
    /// Immutable page tree.
    /// </summary>
    public Design Design
    {
        get;
    }
    /// <summary>
    /// Publication instant or null for a working copy.
    /// </summary>
    public DateTime? PublishedAt
    {
        get;
    }
    /// <summary>
    /// Flattened references used for validation and dependency tracking.
    /// </summary>
    public IEnumerable<Widget> Widgets => Design.Pages.SelectMany(p => p.Sections).SelectMany(s => s.Widgets);
    /// <summary>
    /// Validates draft changes or freezes a separate publication.
    /// </summary>
    /// <param name="expected">
    /// Original version.
    /// </param>
    /// <param name="draft">
    /// Proposed draft, absent to publish.
    /// </param>
    /// <param name="catalog">
    /// Catalog snapshot.
    /// </param>
    /// <param name="now">
    /// Current instant.
    /// </param>
    /// <returns>
    /// Independent next revision.
    /// </returns>
    public Dashboard Advance(long expected, Design? draft, IReadOnlyList<MetricDefinition> catalog,
        DateTime now)
    {
        Models.Revision.Check(expected, Revision);
        var next = new Dashboard(ProjectId, Id, Revision + 1, draft ?? Design,
            draft == null ? now : null, Template);
        next.RequireBindings(catalog, draft != null);
        return next;
    }

    /// <summary>
    /// Validates the pinned definitions and layout for a new or revised dashboard.
    /// </summary>
    /// <param name="catalog">
    /// Available definitions within the project.
    /// </param>
    /// <param name="readable">
    /// Enforce minimum dimensions for new designs.
    /// </param>
    public void RequireBindings(IReadOnlyList<MetricDefinition> catalog, bool readable)
    {
        var versions = catalog.Where(m => m.Schema.ProjectId == ProjectId)
            .ToDictionary(m => (m.Id, m.Version));
        foreach (var section in Design.Pages.SelectMany(p => p.Sections))
        {
            if (section.Panel is not { Mode: not null } panel)
                continue;
            var tabs = section.Widgets.Where(w => w.Tab != null).ToList();
            var definitions = tabs.Select(w => versions.TryGetValue((w.MetricId, w.MetricVersion),
                out var definition) ? definition : throw new Rejection("unknown_metric")).ToList();
            if (tabs.Any(w => w.Analysis != null ||
                    w.GroupBy != tabs[0].GroupBy || w.WholeMonths != tabs[0].WholeMonths) ||
                definitions.Any(m => m.Schema.TimeZone != definitions[0].Schema.TimeZone) ||
                panel.Mode != "matrix" && definitions.Any(m => !string.Equals(m.Unit,
                    definitions[0].Unit, StringComparison.OrdinalIgnoreCase)) ||
                (panel.Totals || panel.Mode == "stack") &&
                definitions.Any(m => !m.IsAdditive()))
                throw new Rejection("incompatible_aggregation");
        }
        foreach (var page in Design.Pages)
        {
            var widgets = page.Sections.SelectMany(s => s.Widgets).ToDictionary(w => w.Id);
            foreach (var source in widgets.Values)
            {
                if (source.Record is not { } target)
                    continue;
                var table = widgets[target];
                if (!versions.TryGetValue((source.MetricId, source.MetricVersion), out var metric) ||
                    !versions.TryGetValue((table.MetricId, table.MetricVersion), out var records))
                    throw new Rejection("unknown_metric");
                source.RequireRecordTable(table, metric, records);
            }
        }
        foreach (var w in Readings())
        {
            if (readable)
                w.Layout.RequireReadable(w.Type);
            if (!versions.TryGetValue((w.MetricId, w.MetricVersion), out var metric))
                throw new Rejection("unknown_metric");
            // Keep historical publications queryable through Widget.Bind. New designs and
            // publications must establish the common denominator before stacking percentages.
            if (w.Type == "shareBar" && metric.Aggregation == MetricDefinition.RATIO)
                throw new Rejection("incompatible_aggregation");
            w.RequireAxes(metric, versions);
            w.Bind(metric, new(DateOnly.MinValue, DateOnly.MaxValue, "total", null,
                ImmutableDictionary<string, string>.Empty));
        }
    }

    /// <summary>
    /// Lists individual metric queries, including any secondary axes.
    /// </summary>
    /// <returns>
    /// All readings in design order.
    /// </returns>
    public IEnumerable<Widget> Readings() => Widgets.SelectMany(w => w.Readings());

    /// <summary>
    /// Identifies dashboards with explanations governed by a publication audience.
    /// </summary>
    /// <returns>
    /// True when the design contains text or events.
    /// </returns>
    public bool HasContext() => Widgets.Any(w => w.Annotations is { Length: > 0 }) ||
        Design.Pages.SelectMany(p => p.Sections).Any(s => s.Blocks is { Length: > 0 });

    /// <summary>
    /// Removes member-only context before serving a public or scoped client.
    /// </summary>
    /// <param name="scoped">
    /// Suppress related identifiers outside a dataset grant.
    /// </param>
    /// <returns>
    /// A safe projection with unchanged identities and revisions.
    /// </returns>
    public Dashboard ForExternalReaders(bool scoped = false)
    {
        if (!Widgets.Any(w => w.Annotations?.Any(e => !e.Public) == true) &&
            !Design.Pages.SelectMany(p => p.Sections).Any(s =>
                s.Blocks?.Any(b => !b.Public || scoped && b.Dashboard != null) == true))
            return this;
        var pages = Design.Pages.Select(page => page with
        {
            Sections = [.. page.Sections.Select(section => section with
            {
                Blocks = section.Blocks is { } blocks ? [.. blocks.Where(b => b.Public)
                    .Select(b => scoped ? b with { Dashboard = null } : b)] : null,
                Widgets = [.. section.Widgets.Select(w => w.Annotations is { } notes ?
                    w with { Annotations = [.. notes.Where(e => e.Public)] } : w)]
            })]
        });
        return new(ProjectId, Id, Revision, Design with
        {
            Pages = [.. pages]
        }, PublishedAt, Template);
    }

    /// <summary>
    /// Projects visitor-visible content without record access or links outside the approved set.
    /// </summary>
    /// <param name="address">
    /// Visitor address that replaces the internal project identifier.
    /// </param>
    /// <param name="pins">
    /// Live revisions confirmed for the same visitor address.
    /// </param>
    /// <returns>
    /// Public layout shared by preview, navigation and data reads.
    /// </returns>
    public Dashboard ForVisitor(ProjectId address, ImmutableArray<PublicationApproval> pins)
    {
        if (PublishedAt == null || !pins.Any(p => p.Dashboard == Id && p.Revision == Revision))
            throw new Rejection("not_found");
        var visible = pins.Select(p => p.Dashboard).ToHashSet();
        var records = Widgets.Select(w => w.Record).OfType<WidgetId>().ToHashSet();
        var pages = ForExternalReaders().Design.Pages.Select(page => page with
        {
            Tables = null,
            Sections = [.. page.Sections.Where(s => s.Visibility != "records").Select(section =>
                section with
                {
                    Blocks = section.Blocks is { } blocks ? [.. blocks.Select(b =>
                        b.Dashboard != null && !visible.Contains(b.Dashboard)
                            ? b with { Dashboard = null } : b)] : null,
                    Widgets = [.. section.Widgets.Where(w => !records.Contains(w.Id) && w.Columns == null)
                        .Select(w => w with
                        {
                            Record = null,
                            Detail = w.Detail != null && visible.Contains(w.Detail.Dashboard)
                                ? w.Detail : null
                        })]
                })]
        });
        return new(address, Id, Revision, Design with
        {
            Pages = [.. pages]
        }, PublishedAt);
    }

    private const int EVENTS_PER_WIDGET = 32;
    private const int MIN_COLUMNS = 2;
    private const int MAX_COLUMNS = 8;
    private const int MAX_PAGES = 50;
    private const int MAX_SECTION_WIDGETS = 100;
}

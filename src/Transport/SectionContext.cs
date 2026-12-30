using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Explanations grouped by dashboard section.
/// </summary>
/// <param name="Page">
/// Parent page.
/// </param>
/// <param name="Id">
/// Section identifier.
/// </param>
/// <param name="Name">
/// Section title.
/// </param>
/// <param name="Blocks">
/// Visible section content.
/// </param>
/// <param name="Widgets">
/// Charts with visible events.
/// </param>
public sealed record SectionContext(PageId Page, SectionId Id, string Name,
    ImmutableArray<DashboardBlock> Blocks, ImmutableArray<WidgetEvents> Widgets);

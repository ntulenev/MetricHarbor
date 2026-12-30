using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// An ordered collection of reusable widgets.
/// </summary>
/// <param name="Name">
/// Section heading.
/// </param>
/// <param name="Widgets">
/// Widgets in this section.
/// </param>
/// <param name="Visibility">
/// Optional section disclosure.
/// </param>
/// <param name="Panel">
/// Optional grouping instructions.
/// </param>
/// <param name="Year">
/// Optional planning year.
/// </param>
public sealed record TemplateSection(string Name, ImmutableArray<TemplateWidget> Widgets,
    string? Visibility = null, ChartPanel? Panel = null, int? Year = null);

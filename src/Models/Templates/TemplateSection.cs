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
public sealed record TemplateSection(string Name, ImmutableArray<TemplateWidget> Widgets);

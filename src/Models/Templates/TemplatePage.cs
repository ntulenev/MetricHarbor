using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Ordered sections without a source page identifier.
/// </summary>
/// <param name="Name">
/// Page title.
/// </param>
/// <param name="Sections">
/// Ordered page sections.
/// </param>
public sealed record TemplatePage(string Name, ImmutableArray<TemplateSection> Sections);

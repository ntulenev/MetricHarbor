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
/// <param name="Tables">
/// Initial record visibility.
/// </param>
/// <param name="Compact">
/// Use the compact presentation.
/// </param>
/// <param name="Subtitle">
/// Optional report introduction.
/// </param>
/// <param name="SyncFilters">
/// Offer one control for compatible linked dimensions with matching keys on this page.
/// </param>
public sealed record TemplatePage(string Name, ImmutableArray<TemplateSection> Sections,
    string? Tables = null, bool Compact = false, string? Subtitle = null,
    bool SyncFilters = false);

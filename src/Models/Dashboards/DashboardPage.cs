using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Navigable dashboard tab.
/// </summary>
/// <param name="Id">
/// Tab identity.
/// </param>
/// <param name="Name">
/// Label.
/// </param>
/// <param name="Sections">
/// Ordered sections.
/// </param>
/// <param name="Tables">
/// Optional initial visibility of sections marked as records.
/// </param>
/// <param name="Compact">
/// Show the report with a short header and collapsed filter controls.
/// </param>
/// <param name="Subtitle">
/// Optional public description below the page heading.
/// </param>
/// <param name="SyncFilters">
/// Offer one control for compatible linked dimensions with matching keys on this page.
/// </param>
public sealed record DashboardPage(PageId Id, string Name, ImmutableArray<Section> Sections,
    string? Tables = null, bool Compact = false, string? Subtitle = null,
    bool SyncFilters = false);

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
public sealed record DashboardPage(PageId Id, string Name, ImmutableArray<Section> Sections,
    string? Tables = null);

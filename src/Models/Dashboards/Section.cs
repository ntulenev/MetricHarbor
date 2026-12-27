using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Independent grid within a page.
/// </summary>
/// <param name="Id">
/// Section identity.
/// </param>
/// <param name="Name">
/// Heading.
/// </param>
/// <param name="Widgets">
/// Ordered widget placements.
/// </param>
public sealed record Section(SectionId Id, string Name, ImmutableArray<Widget> Widgets);

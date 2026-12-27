using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Editable dashboard content without authorship or server versions.
/// </summary>
/// <param name="Name">
/// Dashboard title.
/// </param>
/// <param name="Pages">
/// Ordered tabs.
/// </param>
/// <param name="Start">
/// Landing tab.
/// </param>
/// <param name="From">
/// Default calendar start.
/// </param>
/// <param name="To">
/// Exclusive calendar end.
/// </param>
public sealed record Design(string Name, ImmutableArray<DashboardPage> Pages, PageId? Start = null,
    DateOnly? From = null, DateOnly? To = null);

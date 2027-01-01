using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Provides one page of report matches and filters from the same authorized snapshot.
/// </summary>
/// <param name="Items">
/// Requested summary page.
/// </param>
/// <param name="Total">
/// Count after filtering, before pagination.
/// </param>
/// <param name="Cursor">
/// Zero-based start of this page.
/// </param>
/// <param name="NextCursor">
/// Start of the next page, absent for the last page.
/// </param>
/// <param name="Sources">
/// Available dashboards and pages before search filters.
/// </param>
/// <param name="Views">
/// Distinct visible team view names.
/// </param>
/// <param name="Inventory">
/// Identifies the ordered, authorized matches across all pages of this search.
/// </param>
public sealed record ReportCatalog(ImmutableArray<ReportEntry> Items, int Total, int Cursor,
    int? NextCursor, ImmutableArray<ReportSource> Sources, ImmutableArray<string> Views, string Inventory);

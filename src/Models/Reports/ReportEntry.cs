using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Identifies a retained report by its page filters without loading notes or measurements.
/// </summary>
/// <param name="Id">
/// Stable report identity.
/// </param>
/// <param name="Dashboard">
/// Owning dashboard.
/// </param>
/// <param name="Page">
/// Published source page.
/// </param>
/// <param name="Title">
/// Page title at capture.
/// </param>
/// <param name="DashboardName">
/// Dashboard name when captured, with a fallback for older reports.
/// </param>
/// <param name="ViewName">
/// Team view name for scheduled captures.
/// </param>
/// <param name="Publication">
/// Captured publication revision.
/// </param>
/// <param name="CapturedAt">
/// Capture instant in UTC.
/// </param>
/// <param name="From">
/// First reporting day.
/// </param>
/// <param name="To">
/// Exclusive end of the reporting period.
/// </param>
/// <param name="Status">
/// Current approval or withdrawal state.
/// </param>
/// <param name="Incomplete">
/// Whether the capture needed a coverage explanation.
/// </param>
/// <param name="Previous">
/// Original edition for a correction.
/// </param>
/// <param name="Filters">
/// Selected values by page field, including single and multiple choices.
/// </param>
/// <param name="SelectionLabels">
/// Field names at capture, when available.
/// </param>
/// <param name="UseFullId">
/// Indicates that another matching edition has the same short reference.
/// </param>
public sealed record ReportEntry(EditionId Id, DashboardId Dashboard, PageId Page,
    string Title, string DashboardName, string? ViewName, long Publication, DateTime CapturedAt,
    DateOnly From, DateOnly To, string Status, bool Incomplete, EditionId? Previous,
    ImmutableDictionary<string, ImmutableArray<string>> Filters,
    ImmutableDictionary<string, string>? SelectionLabels, bool UseFullId = false)
{
    /// <summary>
    /// Combines exact and alternative matches from a canonical page selection.
    /// </summary>
    /// <param name="selection">
    /// Stored page selection.
    /// </param>
    /// <returns>
    /// Values grouped by their field identity.
    /// </returns>
    public static ImmutableDictionary<string, ImmutableArray<string>> PageFilters(MetricQuery selection)
    {
        var fields = selection.Filters.ToImmutableDictionary(pair => pair.Key,
            pair => ImmutableArray.Create(pair.Value));
        return selection.AnyOf == null ? fields : fields.AddRange(selection.AnyOf);
    }
}

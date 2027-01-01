using System.Security.Cryptography;
using System.Text;

namespace MetricHarbor.Models;

/// <summary>
/// Selects project reports by their captured names, reporting windows and editorial state.
/// </summary>
/// <param name="Text">
/// Literal text within a title, view, edition identifier or selected page filter.
/// </param>
/// <param name="Dashboard">
/// Optional dashboard restriction.
/// </param>
/// <param name="Page">
/// Page within the specified dashboard.
/// </param>
/// <param name="View">
/// Exact captured team view name.
/// </param>
/// <param name="From">
/// First included day of the search window.
/// </param>
/// <param name="To">
/// Exclusive end of the search window.
/// </param>
/// <param name="Status">
/// Published, draft or withdrawn.
/// </param>
/// <param name="Incomplete">
/// Restrict results by coverage.
/// </param>
/// <param name="Correction">
/// Restrict results to corrections or standalone editions.
/// </param>
/// <param name="Order">
/// Newest first by default, oldest first or most recent reporting period.
/// </param>
public sealed record ReportSearch(string? Text = null, DashboardId? Dashboard = null, PageId? Page = null,
    string? View = null, DateOnly? From = null, DateOnly? To = null, string? Status = null,
    bool? Incomplete = null, bool? Correction = null, string? Order = null)
{
    /// <summary>
    /// Filters the bounded project inventory before counting or slicing results.
    /// </summary>
    /// <param name="visible">
    /// Current authorized metadata, excluding expired and retired pages.
    /// </param>
    /// <param name="window">
    /// Validated cursor and maximum item count.
    /// </param>
    /// <returns>
    /// Matches and available filter options with deterministic tie breaking.
    /// </returns>
    public ReportCatalog Select(ReportEntry[] visible, (int Cursor, int Limit) window)
    {
        if (From >= To || Page != null && Dashboard == null || Text?.Length > SEARCH_LIMIT ||
            View?.Length > SEARCH_LIMIT || Order is not (null or "newest" or "oldest" or "period") ||
            Status is not (null or "published" or "draft" or "withdrawn"))
            throw new Rejection("invalid_request");

        var newest = visible.OrderByDescending(row => row.CapturedAt).ThenBy(row => row.Id.Value).ToArray();
        var names = newest.DistinctBy(row => row.Dashboard)
            .ToDictionary(row => row.Dashboard, row => row.DashboardName);
        var sources = newest.DistinctBy(row => (row.Dashboard, row.Page))
            .Select(row => new ReportSource(row.Dashboard, row.Page, names[row.Dashboard], row.Title));
        var views = newest.Select(row => row.ViewName).OfType<string>().Distinct()
            .Order(StringComparer.Ordinal);
        var term = Text?.Trim();
        var matches = newest.Where(row => Matches(row, term));
        var sorted = Order switch
        {
            "oldest" => matches.OrderBy(row => row.CapturedAt),
            "period" => matches.OrderByDescending(row => row.To).ThenByDescending(row => row.From),
            _ => matches
        };
        var results = sorted.ToArray();
        // Include only authorized matches. Equal totals can hide a removal and insertion.
        var ids = results.Select(row => row.Id.ToString()).ToArray();
        var inventory = Convert.ToHexString(SHA256.HashData(Encoding.ASCII.GetBytes(string.Concat(ids))));
        var prefixes = ids.GroupBy(id => id[..REFERENCE_LENGTH])
            .Where(group => group.Skip(1).Any()).Select(group => group.Key).ToHashSet();
        var items = results.Skip(window.Cursor).Take(window.Limit)
            .Select(row => prefixes.Contains(row.Id.ToString()[..REFERENCE_LENGTH])
                ? row with
                {
                    UseFullId = true
                } : row).ToArray();
        var next = window.Cursor + items.Length;
        return new([.. items], results.Length, window.Cursor, next < results.Length ? next : null,
            [.. sources], [.. views], inventory);
    }

    private bool Matches(ReportEntry row, string? term) =>
        (Dashboard == null || row.Dashboard == Dashboard) && (Page == null || row.Page == Page) &&
        (View == null || row.ViewName == View) && (Status == null || row.Status == Status) &&
        (From == null || row.To > From) && (To == null || row.From < To) &&
        (Incomplete == null || row.Incomplete == Incomplete) &&
        (Correction == null || (row.Previous != null) == Correction) &&
        (string.IsNullOrEmpty(term) || row.Title.Contains(term, StringComparison.OrdinalIgnoreCase) ||
            row.DashboardName.Contains(term, StringComparison.OrdinalIgnoreCase) ||
            row.ViewName?.Contains(term, StringComparison.OrdinalIgnoreCase) == true ||
            row.Filters.Any(field => field.Value.Any(value =>
                value.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                row.SelectionLabels?.GetValueOrDefault(field.Key)
                    ?.Contains(term, StringComparison.OrdinalIgnoreCase) == true) ||
            row.Id.ToString().Contains(term, StringComparison.OrdinalIgnoreCase) ||
            row.Previous?.ToString().Contains(term, StringComparison.OrdinalIgnoreCase) == true);

    private const int REFERENCE_LENGTH = 8;
    private const int SEARCH_LIMIT = 256;
}

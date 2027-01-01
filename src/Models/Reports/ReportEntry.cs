namespace MetricHarbor.Models;

/// <summary>
/// Identifies a retained report without its filters, notes or measurement payload.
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
public sealed record ReportEntry(EditionId Id, DashboardId Dashboard, PageId Page,
    string Title, string DashboardName, string? ViewName, long Publication, DateTime CapturedAt,
    DateOnly From, DateOnly To, string Status, bool Incomplete, EditionId? Previous);

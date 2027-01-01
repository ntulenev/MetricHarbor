using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Describes an edition without loading captured series.
/// </summary>
/// <param name="Id">
/// Stable edition and replay identity.
/// </param>
/// <param name="Dashboard">
/// Source dashboard.
/// </param>
/// <param name="Page">
/// Published page included in the edition.
/// </param>
/// <param name="Publication">
/// Source publication revision.
/// </param>
/// <param name="Title">
/// Title of the captured page.
/// </param>
/// <param name="CapturedAt">
/// UTC time of the capture.
/// </param>
/// <param name="ExpiresAt">
/// End of the retention period.
/// </param>
/// <param name="Incomplete">
/// At least one result is missing, stale or has a gap.
/// </param>
/// <param name="Revision">
/// Concurrency token for approval and withdrawal.
/// </param>
/// <param name="Status">
/// Current editorial state.
/// </param>
/// <param name="PublishedAt">
/// First approval time, if approved.
/// </param>
/// <param name="Previous">
/// Original edition for a corrected result.
/// </param>
/// <param name="DashboardName">
/// Original dashboard name where available.
/// </param>
/// <param name="ViewName">
/// Team view used for scheduled capture.
/// </param>
/// <param name="From">
/// Requested first day.
/// </param>
/// <param name="To">
/// Exclusive requested end.
/// </param>
/// <param name="Selection">
/// Canonical period and page selections for distinguishing captures of the same page.
/// </param>
/// <param name="SelectionLabels">
/// Captured names of linked fields, absent for older editions.
/// </param>
/// <param name="CurrentPublication">
/// Revision of the published source at the time of this authorized history read.
/// </param>
public sealed record ReportSummary(EditionId Id, DashboardId Dashboard, PageId Page,
    long Publication, string Title, DateTime CapturedAt, DateTime ExpiresAt,
    bool Incomplete, long Revision, string Status, DateTime? PublishedAt, EditionId? Previous,
    string? DashboardName, string? ViewName, DateOnly From, DateOnly To, MetricQuery Selection,
    ImmutableDictionary<string, string>? SelectionLabels, long CurrentPublication);

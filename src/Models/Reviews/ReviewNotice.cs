using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// One actionable report edition with current delivery context for captured readings.
/// </summary>
/// <param name="Id">
/// Edition requested by the reader.
/// </param>
/// <param name="Dashboard">
/// Source dashboard.
/// </param>
/// <param name="Page">
/// Source page.
/// </param>
/// <param name="Title">
/// Captured display title.
/// </param>
/// <param name="At">
/// Publication or capture time.
/// </param>
/// <param name="Incomplete">
/// Whether the captured values need review.
/// </param>
/// <param name="DashboardName">
/// Name of the dashboard at capture, when recorded.
/// </param>
/// <param name="ViewName">
/// Name of the team view for scheduled captures.
/// </param>
/// <param name="From">
/// Requested first day.
/// </param>
/// <param name="To">
/// Exclusive requested end.
/// </param>
/// <param name="Previous">
/// Original report for a linked correction.
/// </param>
/// <param name="Publication">
/// Revision of the source dashboard.
/// </param>
/// <param name="Status">
/// Publication state for the requested queue.
/// </param>
/// <param name="Signals">
/// Current operational signals overlapping the captured readings, visible only to editors.
/// </param>
/// <param name="Selection">
/// Canonical period and page selections for distinguishing captures of the same page.
/// </param>
/// <param name="SelectionLabels">
/// Captured names of selected fields, absent for older editions.
/// </param>
public sealed record ReviewNotice(EditionId Id, DashboardId Dashboard, PageId Page, string Title,
    DateTime At, bool Incomplete, string? DashboardName, string? ViewName, DateOnly From, DateOnly To,
    EditionId? Previous, long Publication, string Status, ImmutableArray<ReviewSignal> Signals,
    MetricQuery Selection, ImmutableDictionary<string, string>? SelectionLabels)
{
    /// <summary>
    /// Whether a pinned reading overlaps a current metric alert.
    /// </summary>
    public bool HasAlerts => Signals.Any(signal => signal.HasAlerts);

    /// <summary>
    /// Whether a pinned reading overlaps a current delivery issue.
    /// </summary>
    public bool HasIssues => Signals.Any(signal => signal.HasIssues);
}

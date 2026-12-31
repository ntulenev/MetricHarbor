using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Captures one consistent page of immutable display readings for later approval.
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
/// <param name="Selection">
/// Requested period and page filter selections.
/// </param>
/// <param name="Readings">
/// Approved display fields from supported widgets.
/// </param>
/// <param name="Reason">
/// Explanation published with an incomplete edition.
/// </param>
public sealed record ReportEdition(EditionId Id, DashboardId Dashboard, PageId Page,
    long Publication, string Title, DateTime CapturedAt, DateTime ExpiresAt,
    bool Incomplete, long Revision, string Status, DateTime? PublishedAt, EditionId? Previous,
    MetricQuery Selection, ImmutableArray<ReportReading> Readings, string? Reason = null)
{
    /// <summary>
    /// Rejects unrepresentable page shapes before any part of the report is persisted.
    /// </summary>
    /// <param name="page">
    /// Page from the current publication.
    /// </param>
    /// <param name="selection">
    /// Resolved request, with canonical linked field identifiers.
    /// </param>
    /// <returns>
    /// Supported aggregate widgets in design order.
    /// </returns>
    public static Widget[] Select(DashboardPage page, MetricQuery selection)
    {
        var widgets = page.Sections.SelectMany(section => section.Widgets).ToArray();
        if (widgets.Length == 0 || widgets.Any(item => item.Type is not ("kpi" or "bar" or
            "line" or "stackedBar" or "heatmap" or "ring" or "labelBar" or "availability") ||
            item.Interval == "hour" || item.Record != null || item.Ranking != null) ||
            page.Sections.Any(section => section.Visibility == "records" || section.Year != null))
            throw new Rejection("invalid_widget");
        if (widgets.Length > WIDGET_LIMIT)
            throw new Rejection("too_large");
        if (selection.Interval != "total" || selection.GroupBy != null || selection.From >= selection.To)
            throw new Rejection("invalid_period");
        var fields = widgets.SelectMany(widget => widget.LinkedFields()).Select(id => id.ToString())
            .ToHashSet(StringComparer.Ordinal);
        if (selection.Filters.Keys.Any(key => !fields.Contains(key)) ||
            selection.AnyOf?.Keys.Any(key => !fields.Contains(key)) == true)
            throw new Rejection("invalid_dimension");
        return widgets;
    }

    /// <summary>
    /// Requires the exact same capture target and filter selection on a repeated request.
    /// </summary>
    /// <param name="dashboard">
    /// Requested source board.
    /// </param>
    /// <param name="page">
    /// Requested source page.
    /// </param>
    /// <param name="publication">
    /// Expected publication revision.
    /// </param>
    /// <param name="query">
    /// Resolved period and selections.
    /// </param>
    /// <param name="previous">
    /// Original edition for a correction.
    /// </param>
    public void RequireReplay(DashboardId dashboard, PageId page, long publication, MetricQuery query,
        EditionId? previous)
    {
        if (Dashboard != dashboard || Page != page || Publication != publication || Previous != previous ||
            Selection.From != query.From || Selection.To != query.To ||
            Selection.Filters.Count != query.Filters.Count ||
            Selection.Filters.Any(p => !query.Filters.TryGetValue(p.Key, out var value) ||
                value != p.Value) ||
            (Selection.AnyOf?.Count ?? 0) != (query.AnyOf?.Count ?? 0) ||
            Selection.AnyOf?.Any(p => query.AnyOf == null ||
                !query.AnyOf.TryGetValue(p.Key, out var values) || !values.SequenceEqual(p.Value)) == true)
            throw new Rejection("batch_conflict");
    }

    /// <summary>
    /// Approves a complete draft or records the required reader-visible exception.
    /// </summary>
    /// <param name="reason">
    /// Explanation for missing or stale results.
    /// </param>
    /// <param name="now">
    /// Current UTC approval time.
    /// </param>
    /// <returns>
    /// The next approved version with unchanged captured results.
    /// </returns>
    public ReportEdition Approve(string? reason, DateTime now)
    {
        if (Status != "draft" || now >= ExpiresAt)
            throw new Rejection("invalid_request");
        var explanation = reason?.Trim();
        if (Incomplete && string.IsNullOrEmpty(explanation) ||
            explanation?.Length > REASON_LIMIT || explanation?.Contains('\0') == true)
            throw new Rejection("invalid_request");
        return this with
        {
            Status = "published",
            PublishedAt = now,
            Revision = Revision + 1,
            Reason = string.IsNullOrEmpty(explanation) ? null : explanation
        };
    }

    /// <summary>
    /// Ends reader visibility without modifying the original captured measurements.
    /// </summary>
    /// <returns>
    /// The withdrawn edition at a new revision.
    /// </returns>
    public ReportEdition Withdraw()
    {
        if (Status is not ("draft" or "published"))
            throw new Rejection("invalid_request");
        return this with { Status = "withdrawn", Revision = Revision + 1 };
    }

    private const int REASON_LIMIT = 500;
    private const int WIDGET_LIMIT = 16;
}

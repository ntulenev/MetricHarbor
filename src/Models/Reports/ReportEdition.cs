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
/// <param name="DashboardName">
/// Dashboard name at capture, absent for legacy editions.
/// </param>
/// <param name="ViewName">
/// Team view name for scheduled reports and their corrections.
/// </param>
/// <param name="CurrentPublication">
/// Current publication observed while opening this edition.
/// </param>
/// <param name="OriginalAvailable">
/// Whether a linked original is still valid for comparison in this response, null for independent editions.
/// </param>
/// <param name="SelectionLabels">
/// Captured names of selected fields, absent for older editions.
/// </param>
public sealed record ReportEdition(EditionId Id, DashboardId Dashboard, PageId Page,
    long Publication, string Title, DateTime CapturedAt, DateTime ExpiresAt,
    bool Incomplete, long Revision, string Status, DateTime? PublishedAt, EditionId? Previous,
    MetricQuery Selection, ImmutableArray<ReportReading> Readings, string? Reason = null,
    string? DashboardName = null, string? ViewName = null, long? CurrentPublication = null,
    bool? OriginalAvailable = null, ImmutableDictionary<string, string>? SelectionLabels = null)
{
    /// <summary>
    /// Fills older calculation metadata only when the exact captured publication is still available.
    /// </summary>
    /// <param name="source">
    /// Current authorized source page.
    /// </param>
    /// <param name="revision">
    /// Revision of the source dashboard.
    /// </param>
    /// <returns>
    /// Readings with known settings or an explicit unknown when reconstruction would be ambiguous.
    /// </returns>
    public ImmutableArray<ReportReading> ResolveReadings(DashboardPage source, long revision)
    {
        if (Publication != revision || Page != source.Id ||
            Readings.All(row => row.Grouped.HasValue && row.Calculation != null))
            return Readings;
        var widgets = source.Sections.SelectMany(section => section.Widgets)
            .ToDictionary(widget => widget.Id);
        return [.. Readings.Select(row =>
            !widgets.TryGetValue(row.Widget, out var widget) || row.Metric != widget.MetricId ||
            row.Data.Version != widget.MetricVersion ? row : row with
            {
                Grouped = row.Grouped ?? widget.GroupBy != null,
                Calculation = row.Calculation ?? ReportCalculation.From(widget, null)
            })];
    }

    /// <summary>
    /// Normalizes repeated field values and refuses query options outside the capture contract.
    /// </summary>
    /// <param name="selection">
    /// Input selection before widget binding.
    /// </param>
    /// <returns>
    /// Canonical selection for replay comparisons.
    /// </returns>
    public static MetricQuery Normalize(MetricQuery selection)
    {
        if (selection.Interval != "total" || selection.GroupBy != null || selection.From >= selection.To)
            throw new Rejection("invalid_period");
        if (selection.Empty || selection.PageFilters != null || selection.LocalFilters != null ||
            selection.PageAnyOf != null || selection.Weekdays != null || selection.Holidays != null)
            throw new Rejection("invalid_dimension");
        if (selection.AnyOf == null)
            return selection;
        var filters = selection.Filters.ToBuilder();
        var alternatives = selection.AnyOf.ToBuilder();
        foreach (var (key, values) in selection.AnyOf)
        {
            if (filters.ContainsKey(key) || values.IsDefaultOrEmpty)
                throw new Rejection("invalid_dimension");
            var unique = values.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal)
                .ToImmutableArray();
            if (unique.Length == 1)
            {
                filters.Add(key, unique[0]);
                alternatives.Remove(key);
            }
            else
                alternatives[key] = unique;
        }
        return selection with
        {
            Filters = filters.ToImmutable(),
            AnyOf = alternatives.Count == 0 ? null : alternatives.ToImmutable()
        };
    }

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
        if (Previous != previous || !Matches(dashboard, page, publication, query))
            throw new Rejection("batch_conflict");
    }

    /// <summary>
    /// Checks the original in the same project snapshot before linking or approving a correction.
    /// </summary>
    /// <param name="original">
    /// Edition resolved by the original identity in the authorized project.
    /// </param>
    /// <param name="now">
    /// UTC retention cutoff.
    /// </param>
    /// <returns>
    /// Null for standalone reports, otherwise whether the original can safely be compared.
    /// </returns>
    public bool? CanCompareOriginal(ReportEdition? original, DateTime now) =>
        Previous == null ? null :
            original is { Status: "published", PublishedAt: not null } &&
            original.Id == Previous && original.Id != Id && original.CapturedAt <= CapturedAt &&
            original.ExpiresAt > now && original.ViewName == ViewName &&
            original.Matches(Dashboard, Page, Publication, Selection);

    /// <summary>
    /// Approves a complete draft or records the required reader-visible exception.
    /// </summary>
    /// <param name="reason">
    /// Explanation for missing or stale results.
    /// </param>
    /// <param name="now">
    /// Current UTC approval time.
    /// </param>
    /// <param name="original">
    /// Retained published edition being corrected, required only for a correction.
    /// </param>
    /// <returns>
    /// The next approved version with unchanged captured results.
    /// </returns>
    public ReportEdition Approve(string? reason, DateTime now, ReportEdition? original = null)
    {
        if (CanCompareOriginal(original, now) == false)
            throw new Rejection("not_found");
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
        return this with
        {
            Status = "withdrawn",
            Revision = Revision + 1
        };
    }

    private bool Matches(DashboardId dashboard, PageId page, long publication, MetricQuery query)
    {
        query = Normalize(query);
        var original = Normalize(Selection);
        return Dashboard == dashboard && Page == page && Publication == publication &&
            original.From == query.From && original.To == query.To &&
            original.Filters.Count == query.Filters.Count &&
            original.Filters.All(p => query.Filters.TryGetValue(p.Key, out var value) &&
                value == p.Value) &&
            (original.AnyOf?.Count ?? 0) == (query.AnyOf?.Count ?? 0) &&
            original.AnyOf?.All(p => query.AnyOf != null &&
                query.AnyOf.TryGetValue(p.Key, out var values) && values.SequenceEqual(p.Value)) != false;
    }

    private const int REASON_LIMIT = 500;
    private const int WIDGET_LIMIT = 16;
}

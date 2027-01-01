using System.Collections.Immutable;
using System.Text;
using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Persists complete bounded report editions and serves metadata without reading the full payload.
/// </summary>
public sealed class ReportStore : IReportStore
{
    /// <summary>
    /// Uses the existing project transaction.
    /// </summary>
    /// <param name="db">
    /// Current database session.
    /// </param>
    public ReportStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public async Task<ReportEdition?> FindAsync(ProjectId project, EditionId id, DateTime now) =>
        (await _db.QueryAsync("""
            select definition from report_editions where project_id=$1 and id=$2 and expires_at>$3
            """, r => JsonSerializer.Deserialize<ReportEdition>(r.GetString(0))!,
            project.Value, id.Value, now)).SingleOrDefault();

    /// <inheritdoc/>
    public async Task InsertAsync(ProjectId project, ReportEdition edition)
    {
        if (_db.Snapshot)
            throw new InvalidOperationException("Report capture requires a project write transaction.");
        var document = JsonSerializer.Serialize(edition);
        if (Encoding.UTF8.GetByteCount(document) > BYTE_LIMIT)
            throw new Rejection("too_large");
        await _db.ExecuteAsync("""
            delete from report_editions where project_id=$1 and expires_at<=$2
            """, project.Value, edition.CapturedAt);
        // Successful captures leave an append-only reservation in the same project transaction.
        // This also covers IDs purged before the current version was installed.
        var capacity = (await _db.QueryAsync("""
            select count(*)::int, coalesce(bool_or(previous_id=$2),false) or
                exists(select 1 from review_runs where project_id=$1 and edition_id=$2) or
                exists(select 1 from audit_entries where project_id=$1 and action='report.capture'
                    and resource=$2::text and result='ok')
            from report_editions where project_id=$1
            """, r => (Count: r.GetInt32(0), Reserved: r.GetBoolean(1)),
            project.Value, edition.Id.Value)).Single();
        if (capacity.Reserved)
            throw new Rejection("batch_conflict");
        ReportCapacity.RequireSlot(capacity.Count);
        await _db.ExecuteAsync("""
            insert into report_editions(project_id,id,dashboard_id,page_id,publication,title,
                revision,status,captured_at,expires_at,incomplete,previous_id,definition)
            values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)
            """, project.Value, edition.Id.Value, edition.Dashboard.Value, edition.Page.Value,
            edition.Publication, edition.Title, edition.Revision, edition.Status, edition.CapturedAt,
            edition.ExpiresAt, edition.Incomplete, edition.Previous?.Value, document);
    }

    /// <inheritdoc/>
    public Task<ReportEntry[]> CatalogAsync(ProjectId project, bool editor, DateTime now) =>
        _db.QueryAsync("""
            select e.id,e.dashboard_id,e.page_id,e.title,
                coalesce(e.definition->>'DashboardName',r.definition#>>'{Design,Name}'),
                e.definition->>'ViewName',e.publication,e.captured_at,
                e.definition->'Selection',e.status,e.incomplete,e.previous_id,
                e.definition->>'SelectionLabels'
            from report_editions e join dashboards d on d.project_id=e.project_id and d.id=e.dashboard_id
            join dashboard_revisions r on r.project_id=d.project_id and r.dashboard_id=d.id
                and r.revision=d.published
            where e.project_id=$1 and ($2 or e.status='published') and e.expires_at>$3
                and exists(select from jsonb_array_elements(r.definition#>'{Design,Pages}') p
                    where p#>>'{Id,Value}'=e.page_id::text)
            """, r =>
        {
            var selection = JsonSerializer.Deserialize<MetricQuery>(r.GetString(8))!;
            return new ReportEntry(new(r.GetGuid(0)), new(r.GetGuid(1)), new(r.GetGuid(2)),
                r.GetString(3), r.GetString(4), r.IsDBNull(5) ? null : r.GetString(5), r.GetInt64(6),
                r.GetDateTime(7), selection.From, selection.To, r.GetString(9), r.GetBoolean(10),
                r.IsDBNull(11) ? null : new(r.GetGuid(11)), ReportEntry.PageFilters(selection),
                r.IsDBNull(12) ? null : JsonSerializer.Deserialize<ImmutableDictionary<string, string>>(
                    r.GetString(12)));
        },
            project.Value, editor, now);

    /// <inheritdoc/>
    public Task<ReportSummary[]> ListAsync(ProjectId project, DashboardId dashboard, PageId page,
        bool editor, long currentPublication, DateTime now) => _db.QueryAsync("""
            select id,publication,title,captured_at,expires_at,incomplete,revision,status,published_at,
                previous_id,definition->>'DashboardName',definition->>'ViewName',
                definition->'Selection',definition->>'SelectionLabels'
            from report_editions
            where project_id=$1 and dashboard_id=$2 and page_id=$3 and expires_at>$4
                and ($5 or status='published') order by captured_at desc,id
            """, r =>
        {
            var selection = JsonSerializer.Deserialize<MetricQuery>(r.GetString(12))!;
            return new ReportSummary(new(r.GetGuid(0)), dashboard, page, r.GetInt64(1),
                r.GetString(2), r.GetDateTime(3), r.GetDateTime(4), r.GetBoolean(5), r.GetInt64(6),
                r.GetString(7), r.IsDBNull(8) ? null : r.GetDateTime(8),
                r.IsDBNull(9) ? null : new(r.GetGuid(9)), r.IsDBNull(10) ? null : r.GetString(10),
                r.IsDBNull(11) ? null : r.GetString(11), selection.From, selection.To, selection,
                r.IsDBNull(13) ? null : JsonSerializer.Deserialize<ImmutableDictionary<string, string>>(
                    r.GetString(13)), currentPublication);
        }, project.Value, dashboard.Value, page.Value, now, editor);

    /// <inheritdoc/>
    public async Task UpdateAsync(ProjectId project, ReportEdition edition)
    {
        var changed = await _db.ExecuteAsync("""
            update report_editions set status=$3,published_at=$4,revision=$5,definition=$6::jsonb
            where project_id=$1 and id=$2 and revision=$5-1
            """, project.Value, edition.Id.Value, edition.Status, edition.PublishedAt,
            edition.Revision, JsonSerializer.Serialize(edition));
        if (changed != 1)
            throw new Rejection("stale_revision");
    }

    private const int BYTE_LIMIT = 2 * 1024 * 1024;
    private readonly ISql _db;
}

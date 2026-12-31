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
        var document = JsonSerializer.Serialize(edition);
        if (Encoding.UTF8.GetByteCount(document) > BYTE_LIMIT)
            throw new Rejection("too_large");
        await _db.ExecuteAsync("""
            delete from report_editions where project_id=$1 and expires_at<=$2
            """, project.Value, edition.CapturedAt);
        var count = await _db.QueryAsync("""
            select count(*) from report_editions where project_id=$1
            """, r => r.GetInt64(0), project.Value);
        if (count.Single() >= PROJECT_LIMIT)
            throw new Rejection("too_large");
        await _db.ExecuteAsync("""
            insert into report_editions(project_id,id,dashboard_id,page_id,publication,title,
                revision,status,captured_at,expires_at,incomplete,previous_id,definition)
            values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)
            """, project.Value, edition.Id.Value, edition.Dashboard.Value, edition.Page.Value,
            edition.Publication, edition.Title, edition.Revision, edition.Status, edition.CapturedAt,
            edition.ExpiresAt, edition.Incomplete, edition.Previous?.Value, document);
    }

    /// <inheritdoc/>
    public Task<ReportSummary[]> ListAsync(ProjectId project, DashboardId dashboard, PageId page,
        bool editor, DateTime now) => _db.QueryAsync("""
            select id,publication,title,captured_at,expires_at,incomplete,revision,status,published_at,
                previous_id from report_editions
            where project_id=$1 and dashboard_id=$2 and page_id=$3 and expires_at>$4
                and ($5 or status='published') order by captured_at desc,id
            """, r => new ReportSummary(new(r.GetGuid(0)), dashboard, page, r.GetInt64(1),
            r.GetString(2), r.GetDateTime(3), r.GetDateTime(4), r.GetBoolean(5), r.GetInt64(6),
            r.GetString(7), r.IsDBNull(8) ? null : r.GetDateTime(8),
            r.IsDBNull(9) ? null : new(r.GetGuid(9))), project.Value, dashboard.Value, page.Value, now,
            editor);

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
    private const int PROJECT_LIMIT = 200;
    private readonly ISql _db;
}

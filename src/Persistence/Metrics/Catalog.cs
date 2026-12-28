using System.Globalization;
using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Persists metric revisions and executes parameterized database aggregations.
/// </summary>
public sealed class Catalog : ICatalog
{
    /// <summary>
    /// Connects the catalog dependencies.
    /// </summary>
    /// <param name="db">
    /// Executes parameterized statements on the current transaction.
    /// </param>
    /// <param name="cache">
    /// Bounded shared cache of aggregate points.
    /// </param>
    public Catalog(ISql db, ISeriesCache cache)
    {
        _db = db;
        _cache = cache;
    }

    /// <inheritdoc/>
    public Task<MetricDefinition[]> ListAsync(ProjectId project, bool published, DashboardId? dashboard =
        null)
    => _db.QueryAsync("""
        select v.definition,v.metric_id,v.version,v.dataset_id,v.schema_version,m.code
        from metric_versions v join metrics m on m.project_id=v.project_id and m.id=v.metric_id
        where v.project_id=$1 and (not $2 or exists(
         select from widget_metrics w join dashboards d on d.project_id=w.project_id and d.id=w.dashboard_id
         and d.published=w.revision
         where w.project_id=v.project_id and w.metric_id=v.metric_id and w.version=v.version and ($3::uuid
         is null or w.dashboard_id=$3)))
        order by m.code,v.version desc
        """, r =>
        {
            var metric = Read(r.GetString(0));
            if (metric.Schema.ProjectId != project || metric.Id.Value != r.GetGuid(1) ||
                metric.Version != r.GetInt32(2) || metric.Schema.Id.Value != r.GetGuid(3) ||
                metric.Schema.Version != r.GetInt32(4) || metric.Key.Value != r.GetString(5))
                throw new InvalidDataException("Metric snapshot does not match its stored version.");
            return metric;
        }, project.Value, published, dashboard?.Value);

    /// <inheritdoc/>
    public async Task SaveAsync(MetricDefinition metric)
    {
        var p = metric.Schema.ProjectId.Value;
        var m = metric.Id.Value;
        if (metric.Version == 1)
            await _db.ExecuteAsync("insert into metrics values($1,$2,$3,1)", p, m, metric.Key.Value);
        else if (await _db.ExecuteAsync(
            "update metrics set version=version+1 where project_id=$1 and id=$2 and " + "version=$3", p, m,
            metric.Version - 1) != 1)
            throw new Rejection("stale_revision");
        await _db.ExecuteAsync("insert into metric_versions values($1,$2,$3,$4,$5,$6,$7::jsonb)", p, m,
            metric.Version, metric.Schema.Id.Value, metric.Schema.Version,
            metric.Schema.Fields.FirstOrDefault(f => f.Key == metric.ValueField)?.Id.Value,
            JsonSerializer.Serialize(metric));
    }

    /// <inheritdoc/>
    public async Task<Series> QueryAsync(MetricDefinition metric, MetricQuery query, DateTime now)
    {
        metric.Check(query);
        var aggregate = metric.Aggregation switch
        {
            "sum" => "sum(num)",
            "countRows" => "count(*)::numeric",
            "avg" => "avg(num)",
            "min" => "min(num)",
            "max" => "max(num)",
            "last" => "num",
            "prepared" => "max(num)",
            _ => throw new InvalidDataException()
        };
        var schema = metric.Schema;
        var info = (await _db.QueryAsync("""
          select last_imported_at,(select w.dashboard_id from widget_metrics w join dashboards d
           on w.project_id=d.project_id and w.dashboard_id=d.id and w.revision=d.published
            where w.project_id=$1 and w.metric_id=$3 and w.version=$4 order by w.dashboard_id limit 1),
            xmin::text,last_changed_at
          from datasets where project_id=$1 and id=$2
          """, r => new
        {
            Changed = r.IsDBNull(3) ? (DateTime?)null : r.GetDateTime(3),
            Generation = r.GetString(2),
            At = r.IsDBNull(0) ? (DateTime?)null : r.GetDateTime(0),
            Link = r.IsDBNull(1) ? null : $"/#{schema.ProjectId}/overview/{r.GetGuid(1)}"
        }, schema.ProjectId.Value, schema.Id.Value, metric.Id.Value, metric.Version)).Single();
        var cacheable = !query.Empty;
        var dimensions = JsonSerializer.Serialize(query.Filters.OrderBy(f => f.Key, StringComparer.Ordinal));
        var identity = $"{schema.ProjectId}/{schema.Id}/{metric.Id}/{metric.Version}";
        var days = $"{query.From.DayNumber}/{query.To.DayNumber}";
        var key = $"{identity}/{days}/{query.Interval}/{info.Generation}/{info.At?.Ticks}" +
            $"/{query.GroupBy?.Value}/{dimensions}";
        Series Result(System.Collections.Immutable.ImmutableArray<Point> points)
        {
            return new(metric.Key, metric.Version, metric.Unit, metric.Precision, query.From, query.To,
                schema.TimeZone,
                query.Interval, query.Filters, points, info.At,
                metric.FreshnessHours is int hours && (info.At == null ||
                    (now - info.At)?.TotalHours > hours),
                info.Link, query.Empty, query.PageFilters, query.LocalFilters, info.Changed ?? info.At);
        }

        if (info.At.HasValue)
            Operations.Freshness.Record((now - info.At.Value).TotalSeconds);
        if (cacheable && _cache.Find(key) is { } hit)
            return Result(hit);
        const int POINT_LIMIT = 50000;
        var select = metric.Aggregation == "last"
            ? "select distinct on (bucket,category) bucket,category,num,1::bigint from input " +
                "order by bucket,category,observed_at desc,row_key collate \"C\" desc"
            : $"select bucket,category,{aggregate},count(num) from input " +
                "group by bucket,category order by bucket,category";
        var rows = await _db.QueryAsync($"""
          with input as (select observed_at,row_key,
           case when $6='total' then null else date_trunc($6,observed_at at time zone $5) end as bucket,
            case when payload->$7::text->>'Kind'<>'null' then payload->$7::text->>'Text' end as category,
           case when payload->$8::text->>'Kind'='number' then (payload->$8::text->>'Text')::numeric end as num
          from observations o where project_id=$1 and dataset_id=$2 and
           observed_at>=($3::date::timestamp at time zone $5) and observed_at<($4::date::timestamp at time
           zone $5)
            and not $10 and ($9::jsonb=jsonb_build_object() or not exists(
                select from jsonb_each_text($9::jsonb) f
                where payload->f.key->>'Kind'='null' or payload->f.key->>'Text' is distinct from f.value)))
          {select} limit {POINT_LIMIT + 1}
          """, r => new
        {
            Point = new Point(r.IsDBNull(0) ? null : r.GetDateTime(0).ToString(query.Interval == "hour" ?
                "yyyy-MM-dd HH:mm" : "yyyy-MM-dd", CultureInfo.InvariantCulture),
             r.IsDBNull(1) ? null : r.GetString(1), r.IsDBNull(2) ? null : r.GetDecimal(2)),
            Count = r.GetInt64(3)
        },
          schema.ProjectId.Value, schema.Id.Value, query.From, query.To, schema.TimeZone, query.Interval,
              query.GroupBy?.Value ?? "", metric.ValueField?.Value ?? "",
              JsonSerializer.Serialize(query.Filters), query.Empty);
        if (rows.Length > POINT_LIMIT)
            throw new Rejection("too_many_points");
        if (metric.Aggregation == "prepared" && rows.Any(r => r.Count != 1))
            throw new Rejection("incompatible_grain");
        var result = Result([.. rows.Select(r => r.Point)]);
        if (cacheable)
            _cache.Remember(key, result.Points);
        return result;
    }
    private static MetricDefinition Read(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<MetricDefinition>(json) ?? throw new InvalidDataException();
        }
        catch (Rejection e) { throw new InvalidDataException("Invalid stored metric.", e); }
    }
    private readonly ISeriesCache _cache;
    private readonly ISql _db;
}

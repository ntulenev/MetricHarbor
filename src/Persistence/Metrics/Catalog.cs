using System.Collections.Immutable;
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
    public Task<MetricMatch[]> DiscoverAsync(ReportScope scope, string search, int offset, int limit)
    {
        var published = scope.Role == "viewer" || scope.Channel is "client" or "public";
        return _db.QueryAsync("""
            with visible as (
              select v.definition,v.metric_id,v.version,v.dataset_id,v.schema_version,m.code,
                max(v.version) over(partition by v.metric_id) as current_version
              from metric_versions v join metrics m on m.id=v.metric_id and m.project_id=v.project_id
              where v.project_id=$1 and ($2::uuid[] is null or v.dataset_id=any($2))
                and (not $3 or exists(
                  select from widget_metrics w join dashboards b on b.project_id=w.project_id
                    and b.id=w.dashboard_id and b.published=w.revision
                  where w.project_id=$1 and w.metric_id=v.metric_id and w.version=v.version))
            ), matches as (
              select * from visible
              where $4='' or strpos(lower(code),lower($4))>0
                or strpos(lower(definition->>'Name'),lower($4))>0
                or strpos(lower(definition->>'Category'),lower($4))>0
                or ($5 and strpos(lower(definition->>'Owner'),lower($4))>0)
              order by code,version desc offset $6 limit $7
            )
            select m.*,d.last_imported_at,usage.ids,usage.names
            from matches m join datasets d on d.project_id=$1 and d.id=m.dataset_id
            cross join lateral (
              select array_agg(b.id order by b.id) ids,
                array_agg(r.definition->'Design'->>'Name' order by b.id) names
              from dashboards b join dashboard_revisions r on r.project_id=$1
                and r.dashboard_id=b.id and r.revision=b.published
              where b.project_id=$1 and exists(
                select from widget_metrics w where w.project_id=$1 and w.dashboard_id=b.id
                and w.revision=b.published and w.metric_id=m.metric_id and w.version=m.version)
                and ($2::uuid[] is null or not exists(
                  select from widget_metrics p join metric_versions v on v.project_id=p.project_id
                    and v.metric_id=p.metric_id and v.version=p.version
                  where p.project_id=$1 and p.dashboard_id=b.id and p.revision=b.published
                    and not (v.dataset_id=any($2))))
            ) usage
            order by m.code,m.version desc
            """, row =>
        {
            var ids = row.IsDBNull(8) ? [] : row.GetFieldValue<Guid[]>(8);
            var names = row.IsDBNull(9) ? [] : row.GetFieldValue<string[]>(9);
            return new MetricMatch(Snapshot(row, scope.ProjectId), row.GetInt32(6),
                row.IsDBNull(7) ? null : row.GetDateTime(7),
                [.. ids.Select((id, i) => new MetricPublication(new(id), names[i]))]);
        }, scope.ProjectId.Value, scope.Allowed?.Select(id => id.Value).ToArray(), published,
            search, scope.Channel != "public", offset, limit);
    }

    /// <inheritdoc/>
    public Task<MetricDefinition[]> ListAsync(ProjectId project, bool published, DashboardId? dashboard =
        null, int offset = 0, int? limit = null, IReadOnlyCollection<DatasetId>? allowed = null,
        MetricKey? key = null, int? version = null)
    => _db.QueryAsync("""
        select v.definition,v.metric_id,v.version,v.dataset_id,v.schema_version,m.code
        from metric_versions v join metrics m on m.project_id=v.project_id and m.id=v.metric_id
        where v.project_id=$1 and (not $2 or exists(
         select from widget_metrics w join dashboards d on d.project_id=w.project_id and d.id=w.dashboard_id
         and d.published=w.revision
         where w.project_id=v.project_id and w.metric_id=v.metric_id and w.version=v.version and ($3::uuid
         is null or w.dashboard_id=$3)))
        and ($4::uuid[] is null or v.dataset_id=any($4::uuid[]))
        and ($7::text is null or m.code=$7) and ($8::int is null or v.version=$8)
          order by m.code,v.version desc offset $5 limit $6::int
        """, r => Snapshot(r, project), project.Value, published, dashboard?.Value,
                allowed?.Select(id => id.Value).ToArray(), offset, limit, key?.Value, version);

    /// <inheritdoc/>
    public Task<MetricDefinition[]> PinnedAsync(ProjectId project, IEnumerable<Widget> widgets)
        => VersionsAsync(project, widgets.Select(w => (w.MetricId, w.MetricVersion)));

    /// <inheritdoc/>
    public Task<MetricDefinition[]> ResolveAsync(ProjectId project, IEnumerable<MetricBinding> bindings)
        => VersionsAsync(project, bindings.Select(b => (b.Id, b.Version)));

    private Task<MetricDefinition[]> VersionsAsync(ProjectId project,
        IEnumerable<(MetricId MetricId, int MetricVersion)> requested)
    {
        var pins = requested.Distinct().ToArray();
        if (pins.Length == 0)
            return Task.FromResult(Array.Empty<MetricDefinition>());
        return _db.QueryAsync("""
            select v.definition,v.metric_id,v.version,v.dataset_id,v.schema_version,m.code
            from unnest($2::uuid[], $3::integer[]) pin(id,version)
            join metric_versions v on v.project_id=$1 and v.metric_id=pin.id and v.version=pin.version
            join metrics m on m.project_id=v.project_id and m.id=v.metric_id
            """, r => Snapshot(r, project), project.Value,
            pins.Select(pin => pin.MetricId.Value).ToArray(),
            pins.Select(pin => pin.MetricVersion).ToArray());
    }

    /// <summary>
    /// Checks the stored definition against the relational identity.
    /// </summary>
    /// <param name="row">
    /// Current version row.
    /// </param>
    /// <param name="project">
    /// Owning project.
    /// </param>
    /// <returns>
    /// A verified metric version.
    /// </returns>
    internal static MetricDefinition Snapshot(Npgsql.NpgsqlDataReader row, ProjectId project)
    {
        var metric = Read(row.GetString(0));
        if (metric.Schema.ProjectId != project || metric.Id.Value != row.GetGuid(1) ||
            metric.Version != row.GetInt32(2) || metric.Schema.Id.Value != row.GetGuid(3) ||
            metric.Schema.Version != row.GetInt32(4) || metric.Key.Value != row.GetString(5))
            throw new InvalidDataException("Metric snapshot does not match its stored version.");
        return metric;
    }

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
        var series = await ReadPageAsync([(metric, query)], now);
        var project = metric.Schema.ProjectId;
        var destinations = await _db.QueryAsync("""
            select w.dashboard_id from widget_metrics w join dashboards d
            on w.project_id=d.project_id and w.dashboard_id=d.id and w.revision=d.published
            where w.project_id=$1 and w.metric_id=$2 and w.version=$3 order by w.dashboard_id limit 1
            """, r => new DashboardId(r.GetGuid(0)), project.Value, metric.Id.Value, metric.Version);
        return series[0] with
        {
            Link = destinations.Length == 0 ? null : $"/#{project}/overview/{destinations[0]}"
        };
    }

    /// <inheritdoc/>
    public async Task<Series[]> ReadPageAsync((MetricDefinition Metric, MetricQuery Query)[] readings,
        DateTime now)
    {
        if (readings.Length == 0)
            return [];
        var project = readings[0].Metric.Schema.ProjectId;
        var ids = readings.Select(pair => pair.Metric.Schema.Id.Value).Distinct().ToArray();
        var datasets = (await _db.QueryAsync("""
            select id,encode(sha256(uuid_send(id) || xidsend(xmin)), 'hex'),last_imported_at,last_changed_at,
                encode(sha256(uuid_send(id)), 'hex')
            from datasets
            where project_id=$1 and id=any($2)
            """, r => new
        {
            Id = new DatasetId(r.GetGuid(0)),
            Generation = r.GetString(1),
            SourceToken = r.GetString(4),
            At = r.IsDBNull(2) ? (DateTime?)null : r.GetDateTime(2),
            Changed = r.IsDBNull(3) ? (DateTime?)null : r.GetDateTime(3)
        }, project.Value, ids)).ToDictionary(d => d.Id);
        var arguments = new List<object?>();
        var clauses = new List<string>();
        var points = new Dictionary<string, ImmutableArray<Point>>();
        var hasRates = readings.Any(pair => pair.Metric.Aggregation == MetricDefinition.RATIO);
        var pending = new Dictionary<string, int>();
        var keys = new List<string>();
        foreach (var (metric, query) in readings)
        {
            metric.Check(query);
            var schema = metric.Schema;
            if (schema.ProjectId != project || !datasets.TryGetValue(schema.Id, out var info))
                throw new Rejection("not_found");
            var dimensions = JsonSerializer.Serialize(query.Filters.OrderBy(f => f.Key,
                StringComparer.Ordinal));
            if (query.AnyOf != null)
                dimensions += JsonSerializer.Serialize(query.AnyOf.OrderBy(f => f.Key,
                    StringComparer.Ordinal));
            if (query.Weekdays != null || query.Holidays != null)
                dimensions += JsonSerializer.Serialize(new
                {
                    query.Weekdays,
                    query.Holidays
                });
            var identity = $"{project}/{schema.Id}/{metric.Id}/{metric.Version}";
            var days = $"{query.From.DayNumber}/{query.To.DayNumber}";
            var key = $"{identity}/{days}/{query.Interval}/{info.Generation}/{info.At?.Ticks}" +
                $"/{query.GroupBy?.Value}/{query.Empty}/{dimensions}";
            keys.Add(key);
            if (points.ContainsKey(key) || pending.ContainsKey(key))
                continue;
            if (query.Empty)
                points[key] = [];
            else if (_cache.Find(key) is { } hit)
                points[key] = hit;
            else
            {
                pending.Add(key, clauses.Count);
                clauses.Add(Aggregate(metric, query, clauses.Count, arguments, hasRates));
            }
        }
        if (clauses.Count > 0)
        {
            const string JOIN = "\nunion all\n";
            var sql = "select * from (" + string.Join(JOIN, clauses) +
                $") grouped order by slot,bucket,category limit {Series.PAGE_LIMIT + 1}";
            var rows = await _db.QueryAsync(sql, r => new
            {
                Slot = r.GetInt32(0),
                Date = r.IsDBNull(1) ? (DateTime?)null : r.GetDateTime(1),
                Group = r.IsDBNull(2) ? null : r.GetString(2),
                Amount = r.IsDBNull(3) ? (decimal?)null : r.GetDecimal(3),
                Count = r.GetInt64(4),
                Denominator = !hasRates || r.IsDBNull(5) ? (decimal?)null : r.GetDecimal(5)
            }, [.. arguments]);
            if (rows.Length > Series.PAGE_LIMIT)
                throw new Rejection("too_many_points");
            var bySlot = rows.ToLookup(row => row.Slot);
            foreach (var (key, slot) in pending)
            {
                var (metric, query) = readings[keys.IndexOf(key)];
                var records = bySlot[slot];
                if (records.Count() > POINT_LIMIT)
                    throw new Rejection("too_many_points");
                if (metric.Aggregation == MetricDefinition.WEIGHTED && records.Any(row => row.Count > 0))
                    throw new Rejection("negative_weight");
                if (metric.Aggregation == "prepared" && records.Any(row => row.Count != 1))
                    throw new Rejection("incompatible_grain");
                var pattern = query.Interval == "hour" ? "yyyy-MM-dd HH:mm" : "yyyy-MM-dd";
                points[key] = [.. records.Select(row =>
                {
                    var date = row.Date?.ToString(pattern, CultureInfo.InvariantCulture);
                    return metric.Aggregation == MetricDefinition.RATIO
                        ? RateInputs.Percentage(date, row.Group, row.Amount, row.Denominator, row.Count)
                        : new Point(date, row.Group, row.Amount)
                        {
                            MissingSummand = metric.Aggregation is "sum" or MetricDefinition.SUM_IF &&
                                row.Count > 0
                        };
                })];
                _cache.Remember(key, points[key]);
            }
        }
        return readings.Select((binding, index) =>
        {
            var (metric, query) = binding;
            var info = datasets[metric.Schema.Id];
            if (info.At.HasValue)
                Operations.Freshness.Record((now - info.At.Value).TotalSeconds);
            var stale = metric.FreshnessHours is int hours &&
                (info.At == null || (now - info.At)?.TotalHours > hours);
            return new Series(metric.Key, metric.Version, metric.Unit, metric.Precision, query.From,
                query.To, metric.Schema.TimeZone, query.Interval, query.Filters, points[keys[index]],
                info.At, stale, null, query.Empty, query.PageFilters, query.LocalFilters,
                info.Changed ?? info.At, info.Generation, info.SourceToken,
                AnyOf: query.AnyOf, PageAnyOf: query.PageAnyOf);
        }).ToArray();
    }

    private static string Aggregate(MetricDefinition metric, MetricQuery query, int slot,
        List<object?> arguments, bool hasRates)
    {
        string Parameter(object value)
        {
            arguments.Add(value);
            return "$" + arguments.Count.ToString(CultureInfo.InvariantCulture);
        }

        var schema = metric.Schema;
        var rate = metric.Aggregation == MetricDefinition.RATIO;
        var padding = hasRates && !rate ? ",null::numeric as basis" : "";
        if (schema.TimeZone == "UTC" && query.GroupBy == null && query.Filters.Count == 0 &&
            query.Weekdays == null && query.Holidays == null &&
            query.AnyOf == null && query.Interval != "hour" && metric.Aggregation is "sum" or "countRows")
        {
            var bucket = query.Interval == "total" ? "null::timestamp" :
                $"date_trunc({Parameter(query.Interval)},day::timestamp)";
            var countRows = metric.Aggregation == "countRows";
            var fields = countRows ? "field=''" :
                $"field in ('',{Parameter(metric.ValueField!.Value)})";
            // The empty field counts all observations. The numeric field counts only supplied values.
            var missing = countRows ? "0::bigint" :
                "sum(case when field='' then samples else -samples end)::bigint";
            var amount = countRows ? "sum(samples)" : "sum(amount) filter (where field<>'')";
            return $"""
                (select {slot} as slot,{bucket} as bucket,null::text as category,
                    {amount} as num,{missing} as samples{padding}
                 from observation_days where project_id={Parameter(schema.ProjectId.Value)}
                   and dataset_id={Parameter(schema.Id.Value)} and {fields}
                   and day>={Parameter(query.From)} and day<{Parameter(query.To)}
                 group by bucket order by bucket limit {POINT_LIMIT + 1})
                """;
        }

        var fraction = MetricDefinition.Percentile(metric.Aggregation);
        var select = fraction.HasValue ? Quantile(Parameter(fraction.Value)) : Grouped(metric.Aggregation);
        var zone = Parameter(schema.TimeZone);
        var interval = Parameter(query.Interval);
        var group = Parameter(query.GroupBy?.Value ?? "");
        var measure = Parameter(metric.ValueField?.Value ?? "");
        var additional = "";
        if ((metric.DenominatorField ?? metric.WeightField) is { } basis)
        {
            var field = Parameter(basis.Value);
            additional = $",case when payload->{field}::text->>'Kind'='number' " +
                $"then (payload->{field}::text->>'Text')::numeric end as basis";
        }
        if (metric.Aggregation == MetricDefinition.DISTINCT)
            additional = $",case when payload->{measure}::text->>'Kind'<>'null' " +
                $"then payload->{measure}::text->>'Text' end as distinct_value";
        if (metric.Condition is { } condition)
        {
            var field = Parameter(condition.Field.Value);
            additional = $",payload->{field}::text->>'Kind'<>'null' and " +
                $"payload->{field}::text->>'Text'={Parameter(condition.EqualsValue)} as matched";
        }
        var predicate = query.Filters.Count == 0 ? "" : $"""
            and not exists(select from jsonb_each_text({Parameter(JsonSerializer.Serialize(query.Filters))}
                ::jsonb) f where payload->f.key->>'Kind'='null'
                or payload->f.key->>'Text' is distinct from f.value)
            """;
        if (query.AnyOf != null)
        {
            var choices = Parameter(JsonSerializer.Serialize(query.AnyOf));
            predicate += $"""
                 and not exists(select from jsonb_each({choices}::jsonb) f
                   where payload->f.key->>'Kind'='null'
                   or (f.value ? (payload->f.key->>'Text')) is not true)
                """;
        }
        if (query.Weekdays is { } days)
            predicate += $" and extract(isodow from observed_at at time zone {zone})::int " +
                $"= any({Parameter(days.ToArray())}::int[])";
        if (query.Holidays is { Length: > 0 } dates)
            predicate += $" and (observed_at at time zone {zone})::date " +
                $"<> all({Parameter(dates.ToArray())}::date[])";
        return $"""
            (with input as (select observed_at,row_key,
             case when {interval}='total' then null
               else date_trunc({interval},observed_at at time zone {zone}) end as bucket,
             case when payload->{group}::text->>'Kind'<>'null'
               then payload->{group}::text->>'Text' end as category,
             case when payload->{measure}::text->>'Kind'='number'
               then (payload->{measure}::text->>'Text')::numeric end as num{additional}
             from observations where project_id={Parameter(schema.ProjectId.Value)}
               and dataset_id={Parameter(schema.Id.Value)}
               and observed_at>=({Parameter(query.From)}::date::timestamp at time zone {zone})
               and observed_at<({Parameter(query.To)}::date::timestamp at time zone {zone}) {predicate})
             select {slot} as slot, grouped.*{padding} from ({select} limit {POINT_LIMIT + 1}) grouped)
            """;
    }

    private static string Grouped(string calculation)
    {
        if (calculation == "last")
            return "select distinct on (bucket,category) bucket,category,num,1::bigint from input " +
                "order by bucket,category,observed_at desc,row_key collate \"C\" desc";
        var aggregate = calculation switch
        {
            "sum" => "sum(num)",
            "countRows" => "count(*)::numeric",
            "avg" => "avg(num)",
            "min" => "min(num)",
            "max" or "prepared" => "max(num)",
            MetricDefinition.RATIO => "sum(num) filter (where basis is not null)",
            MetricDefinition.DISTINCT => "count(distinct distinct_value collate \"C\")::numeric",
            MetricDefinition.COUNT_IF => "(count(*) filter (where matched))::numeric",
            MetricDefinition.SUM_IF => "case when count(*) filter (where matched)=0 then 0::numeric " +
                "else sum(num) filter (where matched) end",
            MetricDefinition.WEIGHTED =>
                "sum(num*basis)/nullif(sum(basis) filter (where num is not null),0)",
            MetricDefinition.PERCENT_OF_TOTAL =>
                "sum(num)*100/nullif(sum(sum(num)) over(partition by bucket),0)",
            _ => throw new InvalidDataException()
        };
        var samples = calculation switch
        {
            MetricDefinition.RATIO => "count(*) - count(num) filter (where basis is not null), " +
                "sum(basis) filter (where num is not null)",
            MetricDefinition.WEIGHTED => "count(*) filter (where basis<0 and num is not null)",
            "sum" => "count(*) filter (where num is null)",
            MetricDefinition.SUM_IF => "count(*) filter (where matched and num is null)",
            _ => "count(num)"
        };
        return $"select bucket,category,{aggregate},{samples} from input " +
            "group by bucket,category order by bucket,category";
    }

    private static string Quantile(string fraction)
    {
        // Interpolate at (n - 1) * p in numeric arithmetic. The built-in continuous
        // percentile converts numeric values to double precision before ordering.
        return $"""
            select bucket,category,
              min(num) + (max(num)-min(num)) * max(position-floor(position)),count(num)
            from (
              select bucket,category,num,
                row_number() over(partition by bucket,category order by num nulls last)-1 as ordinal,
                (count(num) over(partition by bucket,category)-1)*{fraction}::numeric as position
              from input
            ) ranked
            where ordinal between floor(position) and ceil(position)
            group by bucket,category order by bucket,category
            """;
    }

    private static MetricDefinition Read(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<MetricDefinition>(json) ?? throw new InvalidDataException();
        }
        catch (Rejection e) { throw new InvalidDataException("Invalid stored metric.", e); }
    }
    private const int POINT_LIMIT = 50_000;
    private readonly ISeriesCache _cache;
    private readonly ISql _db;
}

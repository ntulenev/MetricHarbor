using System.Collections.Immutable;
using System.Text.Json;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Stores versioned schemas, observations and import outcomes.
/// </summary>
public sealed class DataStore : IDataStore
{
    /// <summary>
    /// Connects the data store dependencies.
    /// </summary>
    /// <param name="db">
    /// Executes parameterized statements on the current transaction.
    /// </param>
    public DataStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public Task<Dataset[]> ListAsync(ProjectId project)
    => _db.QueryAsync("select definition from datasets where project_id=$1 order by code", r =>
        Decode<Dataset>(r.GetString(0)), project.Value);

    /// <inheritdoc/>
    public async Task<Dataset> GetAsync(ProjectId project, DatasetId dataset)
    => (await _db.QueryAsync("select definition from datasets where project_id=$1 and id=$2", r =>
        Decode<Dataset>(r.GetString(0)), project.Value, dataset.Value)).SingleOrDefault() ??
        throw new Rejection("not_found");

    /// <inheritdoc/>
    public async Task SaveAsync(Dataset schema, bool newVersion)
    {
        var p = schema.ProjectId.Value;
        var d = schema.Id.Value;
        if (schema.Archived)
        {
            var versions = await _db.QueryAsync("""
                select 1 from metric_versions where project_id=$1 and dataset_id=$2 limit 1
                """, r => r.GetInt32(0), p, d);
            schema.CheckRetirement(versions.Length != 0);
        }
        var json = JsonSerializer.Serialize(schema);
        if (schema.Revision == 1)
            await _db.ExecuteAsync("insert into datasets(project_id,id,code,definition,revision) " +
                "values($1,$2,$3,$4::jsonb,1)", p, d, schema.Key.Value, json);
        else if (await _db.ExecuteAsync(
            "update datasets set definition=$3::jsonb,revision=revision+1 where " +
            "project_id=$1 and id=$2 and revision=$4", p, d, json, schema.Revision - 1) != 1)
            throw new Rejection("stale_revision");
        if (!newVersion)
            return;
        await _db.ExecuteAsync("insert into dataset_schemas values($1,$2,$3,$4::jsonb)", p, d, schema.Version,
            json);
        foreach (var f in schema.Fields)
            await _db.ExecuteAsync("insert into schema_fields values($1,$2,$3,$4,$5)", p, d, schema.Version,
                f.Id.Value, f.Key.Value);
    }

    /// <inheritdoc/>
    public Task<Observation[]> RowsAsync(ProjectId project, DatasetId dataset, RowId? id, string search,
        bool descending, int cursor, int limit)
    => _db.QueryAsync("""
        select id,observed_at,row_key,payload,revision from observations where project_id=$1 and
        dataset_id=$2 and
        ($3::uuid is null or id=$3) and ($4='' or position(lower($4) in lower(payload::text))>0)
        order by
        """ + (descending ? " observed_at desc" : " observed_at") + ",row_key limit $5 offset $6", r =>
            new Observation(new(r.GetGuid(0)), r.GetDateTime(1), r.GetString(2),
            Decode<System.Collections.Immutable.ImmutableDictionary<string, FieldValue>>(r.GetString(3)),
            r.GetInt64(4)), project.Value, dataset.Value, id?.Value, search, limit, cursor);

    /// <inheritdoc/>
    public async Task<(int Inserted, int Updated)> WriteAsync(Dataset schema, Observation[] rows,
        BatchId? batch, bool append, bool validateOnly = false)
    {
        var payload = JsonSerializer.Serialize(rows.Select(r => new
        {
            id = r.Id.Value,
            at = r.ObservedAt,
            key = r.RowKey,
            data = r.Values
        }));
        var p = schema.ProjectId.Value;
        var d = schema.Id.Value;
        if (append)
        {
            var conflict = await _db.QueryAsync("""
              select i::int from jsonb_array_elements($3::jsonb) with ordinality as x(v,i)
              join observations o on o.observed_at=(v->>'at')::timestamptz and o.row_key=v->>'key'
              where project_id=$1 and dataset_id=$2 order by i limit 1
              """, r => r.GetInt32(0), p, d, payload);
            if (conflict.Length > 0)
                throw new Rejection("duplicate_key", conflict[0]);
        }
        if (validateOnly)
        {
            if (append)
                return (rows.Length, 0);
            var matches = await _db.QueryAsync("""
                select count(*)::int,(count(*) filter(where not same_delivery_values(o.payload,x.data)))::int
                from jsonb_to_recordset($3::jsonb) x(at timestamptz,key text,data jsonb)
                join observations o on o.observed_at=x.at and o.row_key=x.key
                where o.project_id=$1 and o.dataset_id=$2
                """, r => (r.GetInt32(0), r.GetInt32(1)), p, d, payload);
            var (existing, changed) = matches.Single();
            return (rows.Length - existing, changed);
        }
        var result = await _db.QueryAsync("""
            insert into observations(project_id,dataset_id,schema_version,observed_at,row_key,id,payload,
            revision,batch_id)
            select $1,$2,$3,x.at,x.key,x.id,x.data,1,$4 from
              jsonb_to_recordset($5::jsonb) x(id uuid, at timestamptz,key text,data jsonb)
            on conflict(project_id,dataset_id,observed_at,row_key) do update set
              payload=excluded.payload,revision=observations.revision+1,batch_id=excluded.batch_id,
              schema_version=excluded.schema_version
            where not same_delivery_values(observations.payload,excluded.payload)
            returning revision
            """, r => r.GetInt64(0), p, d, schema.Version, batch?.Value, payload);
        if (result.Length > 0)
            await TouchAsync(schema, batch != null);
        var inserted = result.Count(v => v == 1);
        return (inserted, result.Length - inserted);
    }

    /// <inheritdoc/>
    public async Task EditAsync(Dataset schema, RowId id, Observation? row, long expected)
    {
        var p = schema.ProjectId.Value;
        var d = schema.Id.Value;
        var count = row == null ? await _db.ExecuteAsync(
            "delete from observations where project_id=$1 and dataset_id=$2 and id=$3 " + "and revision=$4",
            p, d, id.Value, expected) :
          await _db.ExecuteAsync("update observations set " +
              "revision=revision+1,payload=$5::jsonb,schema_version=$6,batch_id=null " +
              "where project_id=$1 and dataset_id=$2 and id=$3 and revision=$4", p, d, id.Value, expected,
              JsonSerializer.Serialize(row.Values), schema.Version);
        if (count != 1)
            throw new Rejection("stale_revision");
        await TouchAsync(schema, false);
    }

    /// <inheritdoc/>
    public async Task<Delivery?> LookupAsync(ProjectId project, DatasetId dataset, BatchId batch)
    => (await _db.QueryAsync("select fingerprint,receipt-'KeyMarks' from import_batches " +
        "where project_id=$1 and " +
        "dataset_id=$2 and batch_id=$3", r => new Delivery(r.GetString(0), Decode<Receipt>(r.GetString(1))),
        project.Value, dataset.Value, batch.Value)).SingleOrDefault();

    /// <inheritdoc/>
    public Task RecordAsync(ProjectId project, DatasetId dataset, Delivery value,
        ImmutableArray<Observation> accepted)
    {
        var marks = accepted.Select(row => KeyMark(dataset, row)).ToArray();
        return _db.ExecuteAsync("""
            insert into import_batches(project_id,dataset_id,batch_id,fingerprint,receipt)
            values($1,$2,$3,$4,$5::jsonb || jsonb_build_object('KeyMarks',$6::text[]))
            """, project.Value, dataset.Value, value.Receipt.BatchId.Value, value.Fingerprint,
            JsonSerializer.Serialize(value.Receipt), marks);
    }

    private static string KeyMark(DatasetId dataset, Observation row)
    {
        var key = FormattableString.Invariant($"{dataset.Value:D}/{row.ObservedAt.Ticks}/{row.RowKey}");
        var bytes = System.Text.Encoding.UTF8.GetBytes(key);
        return Convert.ToBase64String(System.Security.Cryptography.SHA256.HashData(bytes));
    }

    /// <inheritdoc/>
    public async Task<Reconciliation> ReconcileAsync(ProjectId project, DatasetId dataset,
        IReadOnlyList<BatchId> batches)
    {
        var ids = batches.Select(b => b.Value).Distinct().ToArray();
        var results = await _db.QueryAsync("""
            select receipt-'KeyMarks',array(select jsonb_array_elements_text(receipt->'KeyMarks'))
            from import_batches where project_id=$1 and dataset_id=$2 and batch_id=any($3)
            order by array_position($3,batch_id)
            """, r => (Decode<Receipt>(r.GetString(0)), r.GetFieldValue<string[]>(1)),
            project.Value, dataset.Value, ids);
        return Reconciliation.Summarize(results);
    }

    /// <inheritdoc/>
    public Task<Receipt[]> HistoryAsync(ProjectId project, DatasetId dataset, int cursor, int limit,
        bool rejectedOnly)
    => _db.QueryAsync("select receipt-'KeyMarks' from import_batches " +
        "where project_id=$1 and dataset_id=$2 " +
        "and (not $5 or receipt->>'Status'='rejected') order by at desc,batch_id limit $3 offset $4",
        r => Decode<Receipt>(r.GetString(0)), project.Value, dataset.Value, limit, cursor, rejectedOnly);
    private async Task TouchAsync(Dataset schema, bool delivery)
    {
        await _db.ExecuteAsync("""
            update datasets set last_changed_at=now(),
                last_imported_at=case when $3 then now() else last_imported_at end
            where project_id=$1 and id=$2
            """, schema.ProjectId.Value, schema.Id.Value, delivery);
        if (delivery)
            await _db.ExecuteAsync("update projects set last_imported_at=now() where project_id=$1",
                schema.ProjectId.Value);
    }
    private static T Decode<T>(string text)
    {
        try
        {
            return JsonSerializer.Deserialize<T>(text) ?? throw new InvalidDataException();
        }
        catch (Exception e) when (e is Rejection or
            JsonException)
        {
            throw new InvalidDataException("Invalid stored record.", e);
        }
    }
    private readonly ISql _db;
}

using System.Collections.Immutable;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Authorizes schema changes, row editing and atomic deliveries.
/// </summary>
public sealed class DataService : IDataService
{
    /// <summary>
    /// Connects the data service dependencies.
    /// </summary>
    /// <param name="work">
    /// Runs this use case and its audit event in one transaction.
    /// </param>
    /// <param name="access">
    /// Resolves the caller's current project permissions.
    /// </param>
    /// <param name="store">
    /// Reads source definitions and persists observations.
    /// </param>
    /// <param name="registry">
    /// Loads project state and records authorized operations.
    /// </param>
    /// <param name="clock">
    /// Supplies UTC times for validity and freshness decisions.
    /// </param>
    public DataService(IWork work, IAccess access, IDataStore store, IRegistry registry, IClock clock)
    {
        _work = work;
        _access = access;
        _store = store;
        _registry = registry;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<Dataset[]> ListAsync(Actor actor, ProjectId project, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        (await _access.EnterAsync(actor, project, false, false)).Demand("admin editor");
        return await _store.ListAsync(project);
    }, false, token);

    /// <inheritdoc/>
    public Task<Dataset> GetAsync(Actor actor, ProjectId project, DatasetId dataset, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        (await _access.EnterAsync(actor, project, false, false)).Demand("admin editor writer", dataset);
        return await _store.GetAsync(project, dataset);
    }, false, token);

    /// <inheritdoc/>
    public Task<Dataset> DefineAsync(Actor actor, Dataset schema, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, schema.ProjectId, true, false);
        s.Demand("admin");
        await _store.SaveAsync(schema, true);
        await LogAsync(s, schema.Id, "dataset.create");
        return schema;
    }, false, token);

    /// <inheritdoc/>
    public Task<Dataset> ChangeAsync(Actor actor, ProjectId project, DatasetId dataset, Field? field,
        string? name, bool? archived, long expected, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, true, false);
        s.Demand("admin");
        var old = await _store.GetAsync(project, dataset);
        var schema = field == null ? old.Configure(name ?? old.Name, archived ?? old.Archived, expected) :
            old.Extend(field, expected);
        await _store.SaveAsync(schema, field != null);
        await LogAsync(s, dataset, "dataset.change");
        return schema;
    }, false, token);

    /// <inheritdoc/>
    public Task<Observation[]> RowsAsync(Actor actor, ProjectId project, DatasetId dataset, RowId? id,
        string search, bool descending, int cursor, int limit, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        (await _access.EnterAsync(actor, project, false, false)).Demand("admin editor", dataset);
        await _store.GetAsync(project, dataset);
        return await _store.RowsAsync(project, dataset, id, search, descending, cursor, limit);
    }, false, token);

    /// <inheritdoc/>
    public Task<Observation?> EditAsync(Actor actor, ProjectId project, DatasetId dataset, RowId? id,
        ImportBatch? input, long expected, CancellationToken token)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, true, false);
        s.Demand("admin editor", dataset);
        var schema = await _store.GetAsync(project, dataset);
        if (schema.Archived)
            throw new Rejection("archived");
        var row = input?.Validate(schema).Single();
        if (id == null && row != null)
            await _store.WriteAsync(schema, [row], null, true);
        else if (id != null)
        {
            var old = (await _store.RowsAsync(project, dataset, id, "", false, 0, 1)).SingleOrDefault() ??
                throw new Rejection("not_found");
            Revision.Check(expected, old.Revision);
            if (row != null && (row.ObservedAt != old.ObservedAt || row.RowKey != old.RowKey))
                throw new Rejection("immutable_key");
            if (row != null)
                row = row with
                {
                    Id = id,
                    Revision = expected + 1
                };
            await _store.EditAsync(schema, id, row, expected);
        }
        await LogAsync(s, dataset, row == null ? "row.delete" : id == null ? "row.add" : "row.edit");
        return row;
    }, false, token);

    /// <inheritdoc/>
    public async Task<Receipt> ImportAsync(Actor actor, ProjectId project, DatasetId dataset,
        ImportBatch batch, bool validateOnly, CancellationToken token)
    {
        var started = System.Diagnostics.Stopwatch.GetTimestamp();
        var fingerprint = batch.Fingerprint();
        var result = await _work.RunAsync(async () =>
        {
            var s = await _access.EnterAsync(actor, project, !validateOnly, false);
            if (s.Project.Archived)
                throw new Rejection("archived");
            s.Demand("admin editor writer", dataset);
            var schema = await _store.GetAsync(project, dataset);
            var earlier = await _store.LookupAsync(project, dataset, batch.BatchId);
            if (earlier != null)
            {
                EnsureOwner(s, earlier.Receipt);
                if (validateOnly && earlier.Receipt.Status == "accepted")
                    batch.CheckReplayTimestamps();
                if (!batch.Matches(earlier.Fingerprint, fingerprint))
                    throw new Rejection("batch_conflict");
                return validateOnly && earlier.Receipt.Status == "accepted"
                    ? earlier.Receipt with
                    {
                        Status = "valid",
                        ValidationBasis = "receipt",
                        CurrentSchemaVersion = schema.Version
                    }
                    : earlier.Receipt;
            }
            Receipt receipt;
            ImmutableArray<Observation> accepted = [];
            var diagnostics = new List<DeliveryIssue>();
            try
            {
                var rows = batch.Validate(schema, diagnostics);
                if (diagnostics.FirstOrDefault() is { } first)
                    throw new Rejection(first.Code, first.Row, first.Field);
                var append = batch.Mode == "append";
                var input = rows.ToArray();
                var guarded = actor.Service && !append;
                var impact = await _store.WriteAsync(schema, input, batch.BatchId, append,
                    validateOnly || guarded);
                if (guarded)
                {
                    batch.CheckWriterImpact(impact.Updated);
                    if (!validateOnly && impact.Inserted + impact.Updated > 0)
                        impact = await _store.WriteAsync(schema, input, batch.BatchId, append);
                }
                accepted = rows;
                receipt = new(batch.BatchId, validateOnly ? "valid" : "accepted", impact.Inserted,
                    impact.Updated, 0, null, null, null, _clock.Now, s.Channel, s.Actor,
                    rows.Min(r => r.ObservedAt), rows.Max(r => r.ObservedAt))
                {
                    Unchanged = rows.Length - impact.Inserted - impact.Updated
                };
            }
            catch (Rejection e)
            {
                var range = batch.Coverage();
                receipt = new(batch.BatchId, "rejected", 0, 0, batch.Rows.Length, e.Code, e.Row, e.Field,
                    _clock.Now, s.Channel, s.Actor, range.Start, range.End)
                {
                    Issues = [.. diagnostics]
                };
            }
            receipt = receipt with
            {
                SchemaVersion = batch.SchemaVersion,
                ValidationBasis = validateOnly ? "forecast" : null,
                CurrentSchemaVersion = validateOnly ? schema.Version : null
            };
            if (!validateOnly)
            {
                await _store.RecordAsync(project, dataset, new(fingerprint, receipt), accepted);
                await LogAsync(s, dataset, "import", receipt.Code ?? "accepted");
            }
            return receipt;
        }, false, token, snapshot: validateOnly && !actor.Service);
        Operations.Import.Record(System.Diagnostics.Stopwatch.GetElapsedTime(started).TotalMilliseconds,
            new("outcome", result.Status), new("channel", actor.Channel));
        if (result.Code != null)
            throw new Rejection(result.Code, result.Row, result.Field) { Issues = result.Issues };
        return result;
    }

    /// <inheritdoc/>
    public Task<Reconciliation> ReconcileAsync(Actor actor, ProjectId project, DatasetId dataset,
        IReadOnlyList<BatchId> batches, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await _access.EnterAsync(actor, project, false, false);
        scope.Demand("admin editor", dataset);
        Reconciliation.Validate(batches);
        await _store.GetAsync(project, dataset);
        return await _store.ReconcileAsync(project, dataset, batches);
    }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<Receipt[]> HistoryAsync(Actor actor, ProjectId project, DatasetId dataset, BatchId? batch,
        int cursor, int limit, CancellationToken token, bool rejectedOnly = false)
    => _work.RunAsync(async () =>
    {
        var s = await _access.EnterAsync(actor, project, false, false);
        s.Demand(batch == null ? "admin editor" : "admin editor writer", dataset);
        await _store.GetAsync(project, dataset);
        if (batch == null)
            return await _store.HistoryAsync(project, dataset, cursor, limit, rejectedOnly);
        var record = await _store.LookupAsync(project, dataset, batch) ?? throw new Rejection("not_found");
        EnsureOwner(s, record.Receipt);
        return new[] { record.Receipt };
    }, false, token);
    private static void EnsureOwner(Scope scope, Receipt result)
    {
        if (scope.Role == "writer" && scope.Actor != result.Actor)
            throw new Rejection("not_found");
    }
    private Task LogAsync(Scope s, DatasetId id, string action, string result = "ok") =>
        _registry.AuditAsync(s.Project.Id, s.Actor, action, id.ToString(), result, s.Channel);
    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IDataStore _store;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
}

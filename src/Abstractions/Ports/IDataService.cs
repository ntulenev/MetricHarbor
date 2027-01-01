using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Authorizes schema changes, row editing and atomic deliveries.
/// </summary>
public interface IDataService
{
    /// <summary>
    /// Lists editable project schemas.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Current definitions.
    /// </returns>
    Task<Dataset[]> ListAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Reads one authorized schema.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Dataset contract.
    /// </returns>
    Task<Dataset> GetAsync(Actor actor, ProjectId project, DatasetId dataset, CancellationToken token);

    /// <summary>
    /// Creates a dataset in the selected project.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="schema">
    /// Selected schema.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Initial definition.
    /// </returns>
    Task<Dataset> DefineAsync(Actor actor, Dataset schema, CancellationToken token);

    /// <summary>
    /// Changes the dataset label or appends a compatible column.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="field">
    /// Field.
    /// </param>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="archived">
    /// Archive flag.
    /// </param>
    /// <param name="expected">
    /// Version expected by the caller.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Revised definition.
    /// </returns>
    Task<Dataset> ChangeAsync(Actor actor, ProjectId project, DatasetId dataset, Field? field, string? name,
        bool? archived, long expected, CancellationToken token);

    /// <summary>
    /// Reads raw observations for editors.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="id">
    /// Resource identity.
    /// </param>
    /// <param name="search">
    /// Text to find.
    /// </param>
    /// <param name="descending">
    /// Whether to sort newest first.
    /// </param>
    /// <param name="cursor">
    /// Number of results to skip.
    /// </param>
    /// <param name="limit">
    /// Page size.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Requested page.
    /// </returns>
    Task<Observation[]> RowsAsync(Actor actor, ProjectId project, DatasetId dataset, RowId? id, string search,
        bool descending, int cursor, int limit, CancellationToken token);

    /// <summary>
    /// Applies a manual edit without allowing key changes.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="id">
    /// Resource identity.
    /// </param>
    /// <param name="input">
    /// Validated command.
    /// </param>
    /// <param name="expected">
    /// Version expected by the caller.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Saved row or null after removal.
    /// </returns>
    Task<Observation?> EditAsync(Actor actor, ProjectId project, DatasetId dataset, RowId? id,
        ImportBatch? input, long expected, CancellationToken token);

    /// <summary>
    /// Validates or delivers an entire idempotent batch.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="batch">
    /// Incoming observations.
    /// </param>
    /// <param name="validateOnly">
    /// Validate Only.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Durable outcome or preview.
    /// </returns>
    Task<Receipt> ImportAsync(Actor actor, ProjectId project, DatasetId dataset, ImportBatch batch,
        bool validateOnly, CancellationToken token);

    /// <summary>
    /// Counts accepted inputs and distinct observation keys within one dataset.
    /// </summary>
    /// <param name="actor">
    /// Project operator requesting reconciliation.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="batches">
    /// Bounded batch identities from the run manifest.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Receipt evidence without observation values.
    /// </returns>
    Task<Reconciliation> ReconcileAsync(Actor actor, ProjectId project, DatasetId dataset,
        IReadOnlyList<BatchId> batches, CancellationToken token);

    /// <summary>
    /// Reads import outcomes subject to ownership.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="batch">
    /// Incoming observations.
    /// </param>
    /// <param name="cursor">
    /// Number of results to skip.
    /// </param>
    /// <param name="limit">
    /// Page size.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <param name="rejectedOnly">
    /// Restrict operator history to rejected deliveries.
    /// </param>
    /// <returns>
    /// Delivery receipts.
    /// </returns>
    Task<Receipt[]> HistoryAsync(Actor actor, ProjectId project, DatasetId dataset, BatchId? batch,
        int cursor, int limit, CancellationToken token, bool rejectedOnly = false);
}

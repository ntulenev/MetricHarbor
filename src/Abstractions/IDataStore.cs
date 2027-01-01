using System.Collections.Immutable;
using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Stores versioned schemas, observations and import outcomes.
/// </summary>
public interface IDataStore
{
    /// <summary>
    /// Reads the project catalog.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <returns>
    /// Available datasets.
    /// </returns>
    Task<Dataset[]> ListAsync(ProjectId project);

    /// <summary>
    /// Reads a dataset in its owning project.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <returns>
    /// Current schema.
    /// </returns>
    Task<Dataset> GetAsync(ProjectId project, DatasetId dataset);

    /// <summary>
    /// Persists catalog metadata and immutable schema versions.
    /// </summary>
    /// <param name="schema">
    /// Selected schema.
    /// </param>
    /// <param name="newVersion">
    /// New Version.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task SaveAsync(Dataset schema, bool newVersion);

    /// <summary>
    /// Reads a bounded page of raw rows.
    /// </summary>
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
    /// <returns>
    /// Matching rows.
    /// </returns>
    Task<Observation[]> RowsAsync(ProjectId project, DatasetId dataset, RowId? id, string search,
        bool descending, int cursor, int limit);

    /// <summary>
    /// Upserts validated rows as one SQL statement.
    /// </summary>
    /// <param name="schema">
    /// Selected schema.
    /// </param>
    /// <param name="rows">
    /// Validated records.
    /// </param>
    /// <param name="batch">
    /// Incoming observations.
    /// </param>
    /// <param name="validateOnly">
    /// Check existing keys and skip all writes for a preview.
    /// </param>
    /// <param name="append">
    /// Append.
    /// </param>
    /// <returns>
    /// Counts of new keys and existing keys with changed values.
    /// </returns>
    Task<(int Inserted, int Updated)> WriteAsync(Dataset schema, Observation[] rows, BatchId? batch,
        bool append, bool validateOnly = false);

    /// <summary>
    /// Checks row revision for edits and deletions.
    /// </summary>
    /// <param name="schema">
    /// Selected schema.
    /// </param>
    /// <param name="id">
    /// Resource identity.
    /// </param>
    /// <param name="row">
    /// Observation to store.
    /// </param>
    /// <param name="expected">
    /// Version expected by the caller.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task EditAsync(Dataset schema, RowId id, Observation? row, long expected);

    /// <summary>
    /// Finds an earlier delivery.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="batch">
    /// Incoming observations.
    /// </param>
    /// <returns>
    /// Original response or no match.
    /// </returns>
    Task<Delivery?> LookupAsync(ProjectId project, DatasetId dataset, BatchId batch);

    /// <summary>
    /// Records the original batch outcome.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="value">
    /// Value to persist.
    /// </param>
    /// <param name="accepted">
    /// Accepted observations for generating private key evidence.
    /// </param>
    /// <returns>
    /// Completion of the operation.
    /// </returns>
    Task RecordAsync(ProjectId project, DatasetId dataset, Delivery value,
        ImmutableArray<Observation> accepted);

    /// <summary>
    /// Counts accepted inputs and distinct observation keys within one dataset.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="batches">
    /// Bounded batch identities from the run manifest.
    /// </param>
    /// <returns>
    /// Receipt evidence without observation values.
    /// </returns>
    Task<Reconciliation> ReconcileAsync(ProjectId project, DatasetId dataset, IReadOnlyList<BatchId> batches);

    /// <summary>
    /// Fetches delivery history.
    /// </summary>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="dataset">
    /// Dataset identity.
    /// </param>
    /// <param name="cursor">
    /// Number of results to skip.
    /// </param>
    /// <param name="limit">
    /// Page size.
    /// </param>
    /// <param name="rejectedOnly">
    /// Restrict paging to rejected deliveries.
    /// </param>
    /// <returns>
    /// Recent import results.
    /// </returns>
    Task<Receipt[]> HistoryAsync(ProjectId project, DatasetId dataset, int cursor, int limit,
        bool rejectedOnly);
}

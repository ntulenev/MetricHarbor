using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Binds the reviewed chunks to a specific destination and optional migration.
/// </summary>
/// <param name="Target">
/// Destination dataset.
/// </param>
/// <param name="Schema">
/// Destination schema version.
/// </param>
/// <param name="Source">
/// Original dataset when migrating.
/// </param>
/// <param name="Backup">
/// Verified recovery point.
/// </param>
/// <param name="Stamp">
/// Dataset state at review.
/// </param>
/// <param name="Count">
/// Total reviewed observations.
/// </param>
/// <param name="File">
/// File fingerprint.
/// </param>
/// <param name="Chunks">
/// Ordered chunk fingerprints.
/// </param>
public sealed record DeliveryPlan(DatasetId Target, int Schema, DatasetId? Source,
    WorkspaceId? Backup, SourceStamp Stamp, int Count, string? File,
    ImmutableArray<string> Chunks) : WorkspaceInput
{
    /// <summary>
    /// Rejected batch in this dataset that prompted a manual correction.
    /// </summary>
    public BatchId? Repair { get; init; }

    /// <summary>
    /// Validates the reviewed file bounds before creating a staging job.
    /// </summary>
    public void Validate()
    {
        const int MAX_ROWS = 600_000;
        const int DIGEST_LENGTH = 64;
        if (Repair != null && Source != null ||
            Count is < 1 or > MAX_ROWS || Chunks.IsDefaultOrEmpty || Chunks.Length > Count ||
            Chunks.Any(c => c.Length != DIGEST_LENGTH || !c.All(char.IsAsciiHexDigitLower)))
            throw new Rejection("invalid_request");
    }
}

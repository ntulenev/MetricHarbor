namespace MetricHarbor.Models;

/// <summary>
/// One validated file segment bound to a single destination.
/// </summary>
/// <param name="Target">
/// Destination schema owner.
/// </param>
/// <param name="Job">
/// Durable job identity or null for a preview.
/// </param>
/// <param name="Batch">
/// Parsed delivery with a stable request identity.
/// </param>
public sealed record DeliveryChunk(DatasetId Target, WorkspaceId? Job, ImportBatch Batch) : WorkspaceInput;

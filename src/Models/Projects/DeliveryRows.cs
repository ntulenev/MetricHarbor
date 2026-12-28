using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Canonical observations ready to inspect or stage.
/// </summary>
/// <param name="Target">
/// Destination dataset.
/// </param>
/// <param name="Job">
/// Checkpoint identity for staging.
/// </param>
/// <param name="Schema">
/// Validated dataset version.
/// </param>
/// <param name="Rows">
/// Normalized observations.
/// </param>
public sealed record DeliveryRows(DatasetId Target, WorkspaceId? Job, int Schema,
    ImmutableArray<Observation> Rows) : WorkspaceInput;

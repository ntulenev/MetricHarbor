using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Evidence for one reporting period from the destination dataset.
/// </summary>
/// <param name="Rows">
/// Total observations in the window.
/// </param>
/// <param name="Present">
/// Required group values present.
/// </param>
/// <param name="Batch">
/// Latest relevant import receipt.
/// </param>
/// <param name="Delivered">
/// Time of the latest accepted delivery.
/// </param>
/// <param name="LastObservation">
/// Latest observation in that delivery.
/// </param>
public sealed record WindowCoverage(long Rows, ImmutableArray<string> Present, BatchId? Batch,
    DateTime? Delivered, DateTime? LastObservation);

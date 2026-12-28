namespace MetricHarbor.Models;

/// <summary>
/// The version and exact storage timestamps used for optimistic concurrency.
/// </summary>
/// <param name="Revision">
/// Expected revision before applying the change.
/// </param>
/// <param name="Changed">
/// Last correction timestamp.
/// </param>
/// <param name="Imported">
/// Last delivery timestamp.
/// </param>
public sealed record SourceStamp(long Revision, string? Changed, string? Imported);

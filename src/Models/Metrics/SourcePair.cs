namespace MetricHarbor.Models;

/// <summary>
/// Two datasets authorized for an atomic source change.
/// </summary>
/// <param name="Previous">
/// Current binding.
/// </param>
/// <param name="Next">
/// Approved replacement.
/// </param>
public sealed record SourcePair(DatasetId Previous, DatasetId Next);

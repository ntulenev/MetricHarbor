namespace MetricHarbor.Models;

/// <summary>
/// Replacement for one versioned observation.
/// </summary>
/// <param name="Id">
/// Observation being corrected.
/// </param>
/// <param name="Revision">
/// Expected revision before applying the change.
/// </param>
/// <param name="Value">
/// Exact numeric text.
/// </param>
public sealed record CorrectionItem(RowId Id, long Revision, string Value);

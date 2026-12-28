namespace MetricHarbor.Models;

/// <summary>
/// Reverses a correction only if every affected row still matches.
/// </summary>
/// <param name="Dataset">
/// Dataset in this project.
/// </param>
/// <param name="Correction">
/// Original correction request.
/// </param>
/// <param name="Reason">
/// Reason retained in the audit history.
/// </param>
public sealed record UndoOrder(DatasetId Dataset, WorkspaceId Correction, string Reason) : WorkspaceInput;

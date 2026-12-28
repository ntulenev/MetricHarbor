namespace MetricHarbor.Models;

/// <summary>
/// A page of observations for review.
/// </summary>
/// <param name="Dataset">
/// Dataset in this project.
/// </param>
/// <param name="Date">
/// UTC calendar date.
/// </param>
/// <param name="Batch">
/// Optional batch constraint.
/// </param>
/// <param name="Row">
/// Optional exact identity.
/// </param>
/// <param name="Term">
/// Exact field value.
/// </param>
/// <param name="Dimension">
/// Field to match.
/// </param>
/// <param name="Offset">
/// First record to show.
/// </param>
/// <param name="Cursor">
/// Last observation of the preceding page, retaining full timestamp precision.
/// </param>
public sealed record RowSearch(DatasetId Dataset, string? Date, BatchId? Batch, RowId? Row,
    string? Term, string? Dimension, int Offset, RowId? Cursor = null) : WorkspaceInput;

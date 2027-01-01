namespace MetricHarbor.Models;

/// <summary>
/// Selects one captured point for an editorial decision.
/// </summary>
/// <param name="Edition">
/// Retained published edition.
/// </param>
/// <param name="Widget">
/// Widget or axis identity in the capture.
/// </param>
/// <param name="Point">
/// Position in the original captured series.
/// </param>
/// <param name="Note">
/// Private decision text.
/// </param>
/// <param name="Issue">
/// Optional existing quality finding for the same dataset.
/// </param>
public sealed record DecisionRequest(EditionId Edition, WidgetId Widget, int? Point, string Note,
    QualityIssueId? Issue = null);

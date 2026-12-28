namespace MetricHarbor.Models;

/// <summary>
/// A bounded window over project operations and their dependencies.
/// </summary>
/// <param name="Offset">
/// First history record to include.
/// </param>
/// <param name="Impact">
/// Independent start of the affected bindings list.
/// </param>
/// <param name="Dataset">
/// Optional dataset for sizing a migration and listing affected consumers.
/// </param>
public sealed record PanelPage(int Offset, int Impact, DatasetId? Dataset = null) : WorkspaceInput;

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
public sealed record PanelPage(int Offset, int Impact) : WorkspaceInput;

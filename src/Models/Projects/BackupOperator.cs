namespace MetricHarbor.Models;

/// <summary>
/// Account authorized to manage full recovery points.
/// </summary>
/// <param name="Id">
/// Project administrator.
/// </param>
public sealed record BackupOperator(UserId Id) : WorkspaceInput;

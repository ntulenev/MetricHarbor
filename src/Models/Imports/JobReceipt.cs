namespace MetricHarbor.Models;

/// <summary>
/// Identity of the durable job acknowledged by a command.
/// </summary>
/// <param name="Id">
/// Stable operation identity.
/// </param>
public sealed record JobReceipt(WorkspaceId Id) : IWorkspaceResult
{
    WorkspaceId? IWorkspaceResult.Identity => Id;
    int? IWorkspaceResult.Affected => null;
}

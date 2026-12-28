namespace MetricHarbor.Models;

/// <summary>
/// Recovery job reference and optional new project identity.
/// </summary>
/// <param name="Id">
/// Referenced recovery job.
/// </param>
/// <param name="Slug">
/// New project address for recovery.
/// </param>
/// <param name="Name">
/// New project name for recovery.
/// </param>
public sealed record BackupOrder(WorkspaceId Id, string? Slug, string? Name) : WorkspaceInput;

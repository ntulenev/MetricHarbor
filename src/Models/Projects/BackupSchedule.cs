namespace MetricHarbor.Models;

/// <summary>
/// Time between automatic backups.
/// </summary>
/// <param name="Days">
/// Days between backups or zero to disable scheduling.
/// </param>
public sealed record BackupSchedule(int Days) : WorkspaceInput;

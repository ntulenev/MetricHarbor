namespace MetricHarbor.Models;

/// <summary>
/// A request to advance an existing migration.
/// </summary>
/// <param name="Job">
/// Migration job.
/// </param>
/// <param name="Reason">
/// Operator justification for cutover or reversal.
/// </param>
public sealed record JobTransition(WorkspaceId Job, string? Reason) : WorkspaceInput;

namespace MetricHarbor.Models;

/// <summary>
/// Append-only record of a project action.
/// </summary>
/// <param name="At">
/// Event time.
/// </param>
/// <param name="Actor">
/// Account or grant.
/// </param>
/// <param name="Action">
/// Operation.
/// </param>
/// <param name="Resource">
/// Resource.
/// </param>
/// <param name="Result">
/// Outcome.
/// </param>
/// <param name="Channel">
/// Origin.
/// </param>
public sealed record AuditEntry(DateTime At, string Actor, string Action, string Resource, string Result,
    string Channel);

namespace MetricHarbor.Models;

/// <summary>
/// Requests one explicit transition of an existing decision.
/// </summary>
/// <param name="Action">
/// Assign, release, close or reopen the work.
/// </param>
/// <param name="Owner">
/// Eligible project editor or administrator for assignment.
/// </param>
/// <param name="Due">
/// Calendar deadline for assignment.
/// </param>
public sealed record DecisionChange(string Action, UserId? Owner = null, DateOnly? Due = null);

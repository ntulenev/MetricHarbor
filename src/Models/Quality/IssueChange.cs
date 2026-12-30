namespace MetricHarbor.Models;

/// <summary>
/// A private triage action on one delivery issue.
/// </summary>
/// <param name="Action">
/// Acknowledge, assign, or comment.
/// </param>
/// <param name="Assignee">
/// Active editor or administrator, or null to unassign.
/// </param>
/// <param name="Comment">
/// Private note for a comment action.
/// </param>
public sealed record IssueChange(string Action, UserId? Assignee, string? Comment);

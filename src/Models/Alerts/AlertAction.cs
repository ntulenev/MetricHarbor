namespace MetricHarbor.Models;

/// <summary>
/// One operator action against a current incident.
/// </summary>
/// <param name="Action">
/// Transition name.
/// </param>
/// <param name="Assignee">
/// New project responder.
/// </param>
/// <param name="Comment">
/// Private note or resolution.
/// </param>
public sealed record AlertAction(string Action, UserId? Assignee, string? Comment);

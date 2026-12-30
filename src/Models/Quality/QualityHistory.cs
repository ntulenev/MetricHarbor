namespace MetricHarbor.Models;

/// <summary>
/// One immutable private event in the issue timeline.
/// </summary>
/// <param name="Revision">
/// Issue revision after this transition.
/// </param>
/// <param name="At">
/// UTC event time.
/// </param>
/// <param name="Kind">
/// Action or detection type.
/// </param>
/// <param name="Actor">
/// Member who performed a manual action.
/// </param>
/// <param name="Assignee">
/// Assigned member after the transition.
/// </param>
/// <param name="Comment">
/// Private comment when applicable.
/// </param>
/// <param name="Finding">
/// Period status at the time of this action.
/// </param>
public sealed record QualityHistory(long Revision, DateTime At, string Kind, UserId? Actor,
    UserId? Assignee, string? Comment, string Finding);

namespace MetricHarbor.Models;

/// <summary>
/// Forecast for a single proposed pause without changing the schedule.
/// </summary>
/// <param name="View">
/// Team view whose future runs are excluded.
/// </param>
/// <param name="Avoided">
/// Projected drafts avoided within this retention window.
/// </param>
/// <param name="Constraint">
/// First remaining conflict with this view paused, if any.
/// </param>
public sealed record PauseImpact(ViewId View, int Avoided, RunConstraint? Constraint);

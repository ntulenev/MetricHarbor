namespace MetricHarbor.Models;

/// <summary>
/// Identifies an eligible schedule and its current owner.
/// </summary>
/// <param name="Project">
/// Owning project.
/// </param>
/// <param name="View">
/// Scheduled team view.
/// </param>
/// <param name="Owner">
/// Approving administrator.
/// </param>
/// <param name="Revision">
/// Version read before the transaction.
/// </param>
/// <param name="DueAt">
/// UTC eligibility time, including retry deferrals.
/// </param>
public sealed record ReviewDue(ProjectId Project, ViewId View, UserId Owner, long Revision, DateTime DueAt);

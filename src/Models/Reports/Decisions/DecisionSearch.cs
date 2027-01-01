namespace MetricHarbor.Models;

/// <summary>
/// Restricts visible decisions before counting and paging.
/// </summary>
/// <param name="Edition">
/// Specific report edition.
/// </param>
/// <param name="Owner">
/// Assigned account.
/// </param>
/// <param name="Through">
/// Inclusive last due date.
/// </param>
/// <param name="Closed">
/// True for completed work, false for outstanding work, null for either.
/// </param>
public sealed record DecisionSearch(EditionId? Edition, UserId? Owner, DateOnly? Through, bool? Closed);

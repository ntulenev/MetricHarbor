namespace MetricHarbor.Models;

/// <summary>
/// Delivery settings observed before editing. A disabled timer is represented by zero.
/// </summary>
/// <param name="Owner">
/// Previously assigned member, or null before the first assignment.
/// </param>
/// <param name="Hours">
/// Previously configured interval in hours.
/// </param>
public sealed record DeliveryExpectationSnapshot(UserId? Owner, int Hours);

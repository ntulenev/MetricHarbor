namespace MetricHarbor.Models;

/// <summary>
/// Identifies the member responsible for timely imports.
/// </summary>
/// <param name="Dataset">
/// Dataset in this project.
/// </param>
/// <param name="Owner">
/// Responsible project member.
/// </param>
/// <param name="Hours">
/// Maximum interval or zero to disable checking.
/// </param>
public sealed record DeliveryExpectation(DatasetId Dataset, UserId? Owner, int Hours) : WorkspaceInput;

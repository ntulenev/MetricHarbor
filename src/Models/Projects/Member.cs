namespace MetricHarbor.Models;

/// <summary>
/// Local assignment for an account.
/// </summary>
/// <param name="UserId">
/// Account identity.
/// </param>
/// <param name="Role">
/// Granted role.
/// </param>
public sealed record Member(UserId UserId, string Role);

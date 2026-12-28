namespace MetricHarbor.Models;

/// <summary>
/// Service integration selected for revocation.
/// </summary>
/// <param name="Id">
/// Service grant identity.
/// </param>
/// <param name="Revision">
/// Expected revision before applying the change.
/// </param>
public sealed record GrantRevision(IntegrationId Id, long Revision);

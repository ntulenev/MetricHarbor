using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Integration request without an issuer secret.
/// </summary>
/// <param name="Subject">
/// External subject.
/// </param>
/// <param name="Profile">
/// Service role.
/// </param>
/// <param name="Datasets">
/// Permitted resources.
/// </param>
/// <param name="Expires">
/// UTC expiry.
/// </param>
public sealed record GrantInput(string Subject, string Profile, DatasetId[] Datasets, DateTime Expires);

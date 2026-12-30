namespace MetricHarbor.Models;

/// <summary>
/// A published metric requested for the right axis.
/// </summary>
/// <param name="Key">
/// Published code.
/// </param>
/// <param name="Version">
/// Required metric version.
/// </param>
public sealed record ProposalAxis(MetricKey Key, int Version);

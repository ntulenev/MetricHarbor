using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Captures the boundaries and unresolved periods of one delivery rule revision.
/// </summary>
/// <param name="Schedule">
/// Assessed rule and last completed window.
/// </param>
/// <param name="FirstPeriod">
/// First local period under monitoring, including queued history.
/// </param>
/// <param name="Unverified">
/// Unresolved findings for the current rule revision.
/// </param>
public sealed record DeliveryEvidence(DeliverySchedule Schedule, DateOnly? FirstPeriod,
    ImmutableArray<DateOnly> Unverified)
{
    /// <summary>
    /// Periods waiting for assessment, independently of confirmed delivery issues.
    /// </summary>
    public ImmutableArray<DateOnly> Pending { get; init; } = [];
}

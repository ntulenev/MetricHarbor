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
/// Open issues and periods still queued for assessment.
/// </param>
public sealed record DeliveryEvidence(DeliverySchedule Schedule, DateOnly? FirstPeriod,
    ImmutableArray<DateOnly> Unverified);

namespace MetricHarbor.Models;

/// <summary>
/// Shows a lead the assessment backlog alongside the latest reporting window.
/// </summary>
/// <param name="Dataset">
/// Dataset under review.
/// </param>
/// <param name="Revision">
/// Current rule revision for conditional edits.
/// </param>
/// <param name="Rule">
/// Reporting requirements.
/// </param>
/// <param name="Latest">
/// Most recent due window assessed for this revision.
/// </param>
/// <param name="MonitoredFrom">
/// First local period under monitoring, including queued history.
/// </param>
/// <param name="PendingPeriods">
/// Number of periods awaiting assessment.
/// </param>
public sealed record DeliveryProgress(DatasetId Dataset, long Revision, DeliveryRule Rule,
    DeliveryAssessment? Latest, DateOnly? MonitoredFrom, int PendingPeriods);

namespace MetricHarbor.Models;

/// <summary>
/// Saved calendar policy and the latest checked reporting period.
/// </summary>
/// <param name="Dataset">
/// Dataset under review.
/// </param>
/// <param name="Revision">
/// Version for conditional edits.
/// </param>
/// <param name="Rule">
/// Period and coverage requirements.
/// </param>
/// <param name="Latest">
/// Last due period checked while enabled.
/// </param>
public sealed record DeliverySchedule(DatasetId Dataset, long Revision, DeliveryRule Rule,
    DeliveryAssessment? Latest);

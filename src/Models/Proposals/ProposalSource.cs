namespace MetricHarbor.Models;

/// <summary>
/// Captures the approved version and input freshness at validation time.
/// </summary>
/// <param name="Metric">
/// Stable metric identity.
/// </param>
/// <param name="Version">
/// Pinned version.
/// </param>
/// <param name="Dataset">
/// Dataset used by the pin.
/// </param>
/// <param name="Latest">
/// Latest catalog version.
/// </param>
/// <param name="Revision">
/// Current dataset revision.
/// </param>
/// <param name="Changed">
/// Latest change to the observations.
/// </param>
/// <param name="Imported">
/// Latest delivery time.
/// </param>
public sealed record ProposalSource(MetricId Metric, int Version, DatasetId Dataset, int Latest,
    long Revision, DateTime? Changed, DateTime? Imported);

namespace MetricHarbor.Abstractions;

/// <summary>
/// Distinguishes foreground transactions from report and background work without tenant labels.
/// </summary>
public enum Workload
{
    /// <summary>
    /// Interactive or maintenance activity outside the tracked workflows.
    /// </summary>
    General,

    /// <summary>
    /// An interactive report edition request.
    /// </summary>
    Report,

    /// <summary>
    /// A due alert scan.
    /// </summary>
    Alert,

    /// <summary>
    /// A scheduled review scan, capture or failure record.
    /// </summary>
    Review
}

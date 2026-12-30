namespace MetricHarbor.Models;

/// <summary>
/// A notification-safe delivery change without private triage or observation values.
/// </summary>
/// <param name="Id">
/// Persistent decimal sequence as an exact cursor.
/// </param>
/// <param name="Issue">
/// Identity shared by the opening and subsequent transitions.
/// </param>
/// <param name="Dataset">
/// Dataset authorized for this reader.
/// </param>
/// <param name="Period">
/// First local reporting date.
/// </param>
/// <param name="At">
/// UTC event time.
/// </param>
/// <param name="Kind">
/// Lifecycle transition.
/// </param>
/// <param name="Finding">
/// Reason for the transition.
/// </param>
public sealed record QualityEvent(string Id, QualityIssueId Issue, DatasetId Dataset, DateOnly Period,
    DateTime At, string Kind, string Finding);

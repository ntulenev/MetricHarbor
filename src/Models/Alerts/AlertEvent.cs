namespace MetricHarbor.Models;

/// <summary>
/// Immutable incident history entry.
/// </summary>
/// <param name="At">
/// Time of recording in UTC.
/// </param>
/// <param name="Kind">
/// Change kind.
/// </param>
/// <param name="Actor">
/// Operator or system.
/// </param>
/// <param name="Comment">
/// Private context.
/// </param>
/// <param name="Watch">
/// State after the transition.
/// </param>
public sealed record AlertEvent(DateTime At, string Kind, UserId? Actor, string? Comment, AlertWatch Watch);

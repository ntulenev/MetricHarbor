namespace MetricHarbor.Models;

/// <summary>
/// One aggregate bucket.
/// </summary>
/// <param name="Date">
/// Local calendar label.
/// </param>
/// <param name="Group">
/// Optional group.
/// </param>
/// <param name="Value">
/// Unrounded result.
/// </param>
public sealed record Point(string? Date, string? Group, decimal? Value);

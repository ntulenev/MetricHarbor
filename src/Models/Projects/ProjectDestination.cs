namespace MetricHarbor.Models;

/// <summary>
/// Published landing page option.
/// </summary>
/// <param name="Path">
/// Dashboard and optional page identifiers.
/// </param>
/// <param name="Title">
/// Title shown to the administrator.
/// </param>
public sealed record ProjectDestination(string Path, string Title);

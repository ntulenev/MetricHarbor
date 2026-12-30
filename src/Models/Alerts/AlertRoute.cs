namespace MetricHarbor.Models;

/// <summary>
/// Nonsecret identity of an approved destination.
/// </summary>
/// <param name="Project">
/// Project boundary.
/// </param>
/// <param name="Alias">
/// Display alias.
/// </param>
/// <param name="Kind">
/// Transport type.
/// </param>
public sealed record AlertRoute(ProjectId Project, string Alias, string Kind);

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Leased group awaiting delivery.
/// </summary>
/// <param name="Project">
/// Project boundary.
/// </param>
/// <param name="Alias">
/// Approved route name.
/// </param>
/// <param name="Revision">
/// Settings revision.
/// </param>
/// <param name="Until">
/// Next retry instant and lease identifier.
/// </param>
/// <param name="Notices">
/// Grouped events.
/// </param>
public sealed record AlertBatch(ProjectId Project, string Alias, long Revision, DateTime Until,
    ImmutableArray<AlertNotice> Notices);

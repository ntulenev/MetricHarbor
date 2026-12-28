using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Grants to revoke atomically.
/// </summary>
/// <param name="Grants">
/// Reviewed grants and versions.
/// </param>
public sealed record GrantSelection(ImmutableArray<GrantRevision> Grants) : WorkspaceInput;

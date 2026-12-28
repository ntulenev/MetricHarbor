using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Complete indexed refusal report for an inspected chunk.
/// </summary>
/// <param name="Errors">
/// Failures in original input order.
/// </param>
public sealed record DeliveryIssues(ImmutableArray<DeliveryIssue> Errors) : IWorkspaceResult
{
    WorkspaceId? IWorkspaceResult.Identity => null;
    int? IWorkspaceResult.Affected => null;
}

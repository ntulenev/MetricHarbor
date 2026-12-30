using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Maps the private inbox and explicit editor decisions.
/// </summary>
internal static class ProposalRoutes
{
    /// <summary>
    /// Registers the versioned project endpoints.
    /// </summary>
    /// <param name="api">
    /// Authenticated API group.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var group = api.MapGroup("/projects/{projectId:guid}/proposals");
        group.MapGet("", (Guid projectId, HttpContext c, IProposals proposals, CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            return proposals.ListAsync(c.Caller(), new(projectId), offset, limit, t);
        });
        group.MapPost("/{id:guid}/review", async (Guid projectId, Guid id, HttpContext c,
            IProposals proposals, CancellationToken t) =>
        {
            var result = await proposals.ReviewAsync(c.Caller(), new(projectId), new(id), c.Expected(), t);
            return c.Reply(result, result.Proposal.Revision);
        }).Produces<ProposalPreview>();
        group.MapPut("/{id:guid}", async (Guid projectId, Guid id, ProposalDecision input,
            HttpContext c, IProposals proposals, CancellationToken t) =>
        {
            var result = await proposals.DecideAsync(c.Caller(), new(projectId), new(id), c.Expected(),
                input, t);
            return c.Reply(result, result.Revision);
        }).Produces<ProposalSummary>();
    }
}

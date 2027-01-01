using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Maps the private follow-up queue separately from public dashboards and captured reports.
/// </summary>
internal static class DecisionRoutes
{
    /// <summary>
    /// Registers authenticated project endpoints for decision review.
    /// </summary>
    /// <param name="api">
    /// Versioned private API group.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var group = api.MapGroup("/projects/{projectId:guid}/decisions");
        group.MapPost("", async (Guid projectId, DecisionRequest input, HttpContext c,
            IDecisions decisions, CancellationToken token) =>
        {
            var result = await decisions.RecordAsync(c.Caller(), new(projectId), input, token);
            return c.Reply(result, result.Revision, c.Request.Path + "/" + result.Id);
        }).Produces<ReportDecision>(StatusCodes.Status201Created);
        group.MapPut("/{id:guid}", async (Guid projectId, Guid id, DecisionChange input,
            HttpContext c, IDecisions decisions, CancellationToken token) =>
        {
            var result = await decisions.ChangeAsync(c.Caller(), new(projectId), new(id), input,
                c.Expected(), token);
            return c.Reply(result, result.Revision);
        }).Produces<ReportDecision>();
        group.MapGet("/{id:guid}", async (Guid projectId, Guid id, HttpContext c, IDecisions decisions,
            CancellationToken token) =>
        {
            var result = await decisions.ReadAsync(c.Caller(), new(projectId), new(id), token);
            return c.Reply(result, result.Revision);
        }).Produces<ReportDecision>();
        group.MapGet("/{id:guid}/history", (Guid projectId, Guid id, HttpContext c, IDecisions decisions,
            CancellationToken token) =>
        {
            if (c.Request.Query.Any(pair => pair.Value.Count != 1))
                throw new Rejection("invalid_request");
            return decisions.HistoryAsync(c.Caller(), new(projectId), new(id), c.Window(), token);
        });
        group.MapGet("", (Guid projectId, Guid? edition, Guid? owner, DateOnly? through, bool? closed,
            HttpContext c, IDecisions decisions, CancellationToken token) =>
        {
            if (c.Request.Query.Any(pair => pair.Value.Count != 1) ||
                !ReportRoutes.CanonicalDate(c.Request.Query, nameof(through), through))
                throw new Rejection("invalid_request");
            var search = new DecisionSearch(edition is Guid report ? new(report) : null,
                owner is Guid member ? new(member) : null, through, closed);
            return decisions.ListAsync(c.Caller(), new(projectId), search, c.Window(), token);
        });
    }
}

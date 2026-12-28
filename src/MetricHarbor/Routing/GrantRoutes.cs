using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;
using MetricHarbor.Transport;

namespace MetricHarbor;

/// <summary>
/// Integration management for project administrators.
/// </summary>
internal static class GrantRoutes
{
    /// <summary>
    /// Registers management operations.
    /// </summary>
    /// <param name="api">
    /// Versioned project API.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var g = api.MapGroup("/projects/{projectId:guid}/integrations");
        g.MapGet("", async (Guid projectId, HttpContext c, IIntegrations service, CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            return await service.ListAsync(c.Caller(), new(projectId), t, offset, limit);
        });
        g.MapGet("/{id:guid}", async (Guid projectId, Guid id, HttpContext c, IIntegrations service,
            CancellationToken t) =>
        {
            var grant = (await service.ListAsync(c.Caller(), new(projectId), t)).SingleOrDefault(g =>
                g.Id.Value == id)
                ?? throw new Rejection("not_found");
            return c.Reply(grant, grant.Revision);
        });
        g.MapPost("", async (Guid projectId, GrantInput input, HttpContext c, IIntegrations service,
            CancellationToken t) =>
        {
            var grant = new IntegrationGrant(new(Guid.NewGuid()), new(projectId),
                Label.Require(input.Subject), input.Profile, [.. input.Datasets ??
                throw new Rejection("invalid_request")], input.Expires, false, 1, null);
            return c.Reply(await service.SaveAsync(c.Caller(), grant.ProjectId, grant, grant.Id, 0, t), 1,
                c.Request.Path + "/" + grant.Id);
        }).Produces<IntegrationGrant>(StatusCodes.Status201Created);
        g.MapPost("/{id:guid}/revoke", async (Guid projectId, Guid id, HttpContext c, IIntegrations service,
            CancellationToken t) =>
            c.Reply(await service.SaveAsync(c.Caller(), new(projectId), null, new(id), c.Expected(), t),
                c.Expected() + 1));
    }
}

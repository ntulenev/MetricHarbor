using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Provides the public project UI with published content only, regardless of session cookies.
/// </summary>
internal static class PublicRoutes
{
    /// <summary>
    /// Maps the read operations available at a shared project link.
    /// </summary>
    /// <param name="group">
    /// Public routes scoped to one project identifier.
    /// </param>
    internal static void Map(RouteGroupBuilder group)
    {
        group.AddEndpointFilter(async (context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            if (context.HttpContext.Request.Query.ContainsKey("draft"))
                throw new Rejection("not_found");
            return await next(context);
        });
        group.MapGet("", async (Guid projectId, IDirectoryService directory, CancellationToken token) =>
            new
            {
                id = projectId,
                name = await directory.PublicNameAsync(new(projectId), token),
                role = "viewer"
            });
        group.MapGet("/dashboards", async (Guid projectId, HttpContext c, IBoards boards, CancellationToken token) =>
            c.Page(await boards.ListAsync(Actor.Visitor, new(projectId), false, token)));
        group.MapGet("/dashboards/{id:guid}", async (Guid projectId, Guid id, IBoards boards, CancellationToken token) =>
            (await boards.ListAsync(Actor.Visitor, new(projectId), false, token))
                .SingleOrDefault(board => board.Id.Value == id) ?? throw new Rejection("not_found"));
        group.MapGet("/dashboards/{id:guid}/widgets/{widgetId:guid}/data",
            (Guid projectId, Guid id, Guid widgetId, HttpContext c, IBoards boards, CancellationToken token) =>
                boards.WidgetAsync(Actor.Visitor, new(projectId), new(id), new(widgetId), MetricRoutes.Query(c.Request.Query), token));
        group.MapGet("/metrics", async (Guid projectId, HttpContext c, IMetrics metrics, CancellationToken token) =>
        {
            var published = await metrics.ListAsync(Actor.Visitor, new(projectId), token);
            return c.Page(published.Select(metric => new
            {
                metric.Id,
                metric.Key,
                metric.Name,
                metric.Version,
                metric.Aggregation,
                metric.Unit,
                metric.Dimensions,
                schema = new
                {
                    fields = metric.Schema.Fields.Where(field => metric.Dimensions.Contains(field.Key))
                        .Select(field => new { field.Id, field.Key, field.Name })
                }
            }));
        });
        group.MapGet("/metrics/{key}/values",
            (Guid projectId, string key, int? version, HttpContext c, IMetrics metrics, CancellationToken token) =>
                metrics.QueryAsync(Actor.Visitor, new(projectId), new(key), version, MetricRoutes.Query(c.Request.Query), token));
    }
}

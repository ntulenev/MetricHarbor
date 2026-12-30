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
        group.MapGet("/dashboards", async (Guid projectId, HttpContext c, IBoards boards,
            CancellationToken token) =>
        {
            var (offset, limit) = c.Window();
            return await boards.ListAsync(Actor.Visitor, new(projectId), false, token,
                offset: offset, limit: limit);
        });
        group.MapGet("/dashboards/{id:guid}", async (Guid projectId, Guid id, IBoards boards,
            CancellationToken token) =>
            (await boards.ListAsync(Actor.Visitor, new(projectId), false, token, new(id)))
                .SingleOrDefault() ?? throw new Rejection("not_found"));
        group.MapGet("/dashboards/{id:guid}/pages/{page:guid}/series",
            async (Guid projectId, Guid id, Guid page, long publication, int? start, int? count,
                HttpContext c, IBoards boards, CancellationToken token) =>
                (await boards.PageAsync(Actor.Visitor, new(projectId), new(id), new(page),
                    MetricRoutes.Query(c.Request.Query), token, publication, start, count))
                    .ToDictionary(pair => pair.Key.ToString(), pair => pair.Value));
        group.MapGet("/dashboards/{id:guid}/widgets/{widgetId:guid}/data",
            (Guid projectId, Guid id, Guid widgetId, long? publication, HttpContext c, IBoards boards,
                CancellationToken token) =>
                boards.WidgetAsync(Actor.Visitor, new(projectId), new(id), new(widgetId),
                    MetricRoutes.Query(c.Request.Query), token, publication));
        group.MapGet("/metric-discovery",
            (Guid projectId, string? search, HttpContext c, IMetrics metrics, CancellationToken t) =>
                MetricRoutes.DiscoverAsync(Actor.Visitor, projectId, search, c, metrics, t));
        group.MapGet("/metrics", async (Guid projectId, Guid? dashboard, HttpContext c, IMetrics metrics,
            CancellationToken token) =>
        {
            var (offset, limit) = c.Window();
            var published = await metrics.ListAsync(Actor.Visitor, new(projectId), token,
                dashboard is { } id ? new(id) : null, offset, limit);
            return published.Items.Select(metric => MetricRoutes.Published(metric, true));
        });
        group.MapGet("/metrics/{key}/values",
            (Guid projectId, string key, int? version, HttpContext c, IMetrics metrics,
                CancellationToken token) =>
                metrics.QueryAsync(Actor.Visitor, new(projectId), new(key), version,
                    MetricRoutes.Query(c.Request.Query), token));
    }
}

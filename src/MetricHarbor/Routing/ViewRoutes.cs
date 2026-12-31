using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Member-only dashboard view and preference endpoints.
/// </summary>
internal static class ViewRoutes
{
    /// <summary>
    /// Registers operations on the authenticated project API.
    /// </summary>
    /// <param name="api">
    /// Versioned project route group.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var g = api.MapGroup("/projects/{projectId:guid}/views");
        g.MapGet("", (Guid projectId, Guid dashboard, bool? defaultsOnly, HttpContext c,
            ILiveViews views, CancellationToken t) =>
            views.ListAsync(c.Caller(), new(projectId), new(dashboard), defaultsOnly == true, t));
        g.MapGet("/{id:guid}", async (Guid projectId, Guid id, HttpContext c, ILiveViews views,
            CancellationToken t) =>
        {
            var view = await views.OpenAsync(c.Caller(), new(projectId), new(id), t);
            return c.Reply(view, view.Revision);
        }).Produces<LiveView>();
        g.MapPost("", async (Guid projectId, ViewInput input, HttpContext c, ILiveViews views,
            CancellationToken t) =>
        {
            var view = await views.SaveAsync(c.Caller(), new(projectId), null, input, null, t);
            return c.Reply(view, view.Revision, c.Request.Path + "/" + view.Id);
        }).Produces<LiveView>(StatusCodes.Status201Created);
        g.MapPut("/{id:guid}", async (Guid projectId, Guid id, ViewInput input, HttpContext c,
            ILiveViews views, CancellationToken t) =>
        {
            var view = await views.SaveAsync(c.Caller(), new(projectId), new(id), input, c.Expected(), t);
            return c.Reply(view, view.Revision);
        }).Produces<LiveView>();
        g.MapDelete("/{id:guid}", async (Guid projectId, Guid id, HttpContext c, ILiveViews views,
            CancellationToken t) =>
        {
            var view = await views.RemoveAsync(c.Caller(), new(projectId), new(id), c.Expected(), t);
            return c.Reply(view, view.Revision);
        }).Produces<LiveView>();
        g.MapGet("/favorites", (Guid projectId, HttpContext c, ILiveViews views, CancellationToken t) =>
            views.FavoritesAsync(c.Caller(), new(projectId), t));
        g.MapPost("/favorites", (Guid projectId, Guid dashboard, bool selected, HttpContext c,
            ILiveViews views, CancellationToken t) =>
            views.FavoriteAsync(c.Caller(), new(projectId), new(dashboard), selected, t));
    }
}

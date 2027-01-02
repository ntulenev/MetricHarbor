using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;
using MetricHarbor.Transport;

namespace MetricHarbor;

/// <summary>
/// Maps dashboard design, publication and read endpoints.
/// </summary>
internal static class BoardRoutes
{
    /// <summary>
    /// Registers the versioned dashboard API.
    /// </summary>
    /// <param name="api">
    /// Authenticated API.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var g = api.MapGroup("/projects/{projectId:guid}/dashboards");
        g.MapGet("/names", async (Guid projectId, HttpContext c, IBoards b, CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            return await b.NamesAsync(c.Caller(), new(projectId), offset, limit, t);
        });
        g.MapPost("/templates/preview",
            (Guid projectId, TemplatePlan plan, HttpContext c, IBoards b, CancellationToken t) =>
                b.ReviewAsync(c.Caller(), new(projectId), plan, null, t));
        g.MapPost("/templates/apply",
            (Guid projectId, TemplatePlan plan, HttpContext c, IBoards b, CancellationToken t) =>
                b.ReviewAsync(c.Caller(), new(projectId), plan, c.Expected(), t));
        g.MapGet("/{id:guid}/context", async (Guid projectId, Guid id, long publication, HttpContext c,
            IBoards b, CancellationToken t) =>
        {
            var board = (await b.ListAsync(c.Caller(), new(projectId), false, t, new(id)))
                .SingleOrDefault() ?? throw new Rejection("not_found");
            return c.Reply(DashboardContext.Read(board, publication), board.Revision);
        }).Produces<DashboardContext>();
        g.MapGet("/{id:guid}/template",
            (Guid projectId, Guid id, long publication, HttpContext c, IBoards b, CancellationToken t) =>
                b.ExportAsync(c.Caller(), new(projectId), new(id), publication, t));
        g.MapGet("", async (Guid projectId, bool? draft, HttpContext c, IBoards b, CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            return await b.ListAsync(c.Caller(), new(projectId), draft == true, t,
                offset: offset, limit: limit);
        });
        g.MapPost("", async (Guid projectId, ChangeInput input, HttpContext c, IBoards b,
            CancellationToken t) =>
        {
            var board = await b.SaveAsync(c.Caller(), new(projectId), null, new(Label.Require(input.Name),
                []), 0, t);
            return c.Reply(board, 1, c.Request.Path + "/" + board.Id + "/draft");
        }).Produces<Dashboard>(StatusCodes.Status201Created);
        foreach (var draft in new[] { true, false })
            g.MapGet(draft ? "/{id:guid}/draft" : "/{id:guid}", async (Guid projectId, Guid id, HttpContext c,
                IBoards b, CancellationToken t) =>
            {
                var board = (await b.ListAsync(c.Caller(), new(projectId), draft, t, new(id)))
                    .SingleOrDefault() ?? throw new Rejection("not_found");
                return c.Reply(board, board.Revision);
            });
        g.MapPut("/{id:guid}/draft", async (Guid projectId, Guid id, Design input, HttpContext c, IBoards b,
            CancellationToken t) =>
            c.Reply(await b.SaveAsync(c.Caller(), new(projectId), new(id), input, c.Expected(), t),
                c.Expected() + 1));
        g.MapPost("/{id:guid}/publish", async (Guid projectId, Guid id, long? audienceRevision, HttpContext c,
            IBoards b, CancellationToken t) =>
            c.Reply(await b.SaveAsync(c.Caller(), new(projectId), new(id), null, c.Expected(), t,
                audienceRevision), c.Expected() + 1));
        g.MapGet("/{id:guid}/pages/{page:guid}/series", async (Guid projectId, Guid id, Guid page,
            long publication, int? start, int? count, HttpContext c, IBoards b, CancellationToken t) =>
            (await b.PageAsync(c.Caller(), new(projectId), new(id), new(page),
                MetricRoutes.Query(c.Request, "publication", "start", "count"), t, publication, start, count))
                .ToDictionary(pair => pair.Key.ToString(), pair => pair.Value));
        g.MapPost("/{id:guid}/pages/{page:guid}/preview", async (Guid projectId, Guid id, Guid page,
            Design design, int? start, int? count, HttpContext c, IBoards b, CancellationToken t) =>
            (await b.PageAsync(c.Caller(), new(projectId), new(id), new(page),
                MetricRoutes.Query(c.Request, "start", "count"), t, c.Expected(), start, count, design))
                .ToDictionary(pair => pair.Key.ToString(), pair => pair.Value));
        g.MapGet("/{id:guid}/widgets/{widgetId:guid}/data", (Guid projectId, Guid id, Guid widgetId,
            long? publication, HttpContext c, IBoards b, CancellationToken t) =>
            b.WidgetAsync(c.Caller(), new(projectId), new(id), new(widgetId),
                MetricRoutes.Query(c.Request, "publication"), t, publication));
        g.MapPost("/{id:guid}/widgets/{widgetId:guid}/preview", (Guid projectId, Guid id, Guid widgetId,
            Design design, HttpContext c, IBoards b, CancellationToken t) =>
            b.WidgetAsync(c.Caller(), new(projectId), new(id), new(widgetId),
                MetricRoutes.Query(c.Request), t, c.Expected(), design));
    }
}

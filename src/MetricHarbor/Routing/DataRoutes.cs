using System.Text.Json;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;
using MetricHarbor.Transport;

namespace MetricHarbor;

/// <summary>
/// REST endpoints for dataset schemas and observations.
/// </summary>
internal static class DataRoutes
{
    /// <summary>
    /// Maps the project dataset resource.
    /// </summary>
    /// <param name="api">
    /// Versioned API group.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var g = api.MapGroup("/projects/{projectId:guid}/datasets");
        g.MapGet("", async (Guid projectId, HttpContext c, IDataService d, CancellationToken t) =>
            c.Page(await d.ListAsync(c.Caller(), new(projectId), t)));
        g.MapPost("", async (Guid projectId, SchemaInput input, HttpContext c, IDataService d,
            CancellationToken t) =>
        {
            var s = await d.DefineAsync(c.Caller(), Dataset.Define(new(projectId), new(input.Key), input.Name,
                input.TimeZone, input.Grain, [.. (input.Fields ??
                throw new Rejection("invalid_request")).Select(f => f?.Define() ??
                throw new Rejection("invalid_request", field: "fields"))]), t);
            return c.Reply(s, s.Revision, c.Request.Path + "/" + s.Id);
        }).Produces<Dataset>(StatusCodes.Status201Created);
        var item = g.MapGroup("/{id:guid}");
        foreach (var path in new[] { "", "/schema" })
            item.MapGet(path, async (Guid projectId, Guid id, HttpContext c, IDataService d,
                CancellationToken t) =>
            {
                var s = await d.GetAsync(c.Caller(), new(projectId), new(id), t);
                return c.Reply(s, s.Revision);
            });
        item.MapPatch("", async (Guid projectId, Guid id, SchemaChange input, HttpContext c, IDataService d,
            CancellationToken t) =>
            c.Reply(await d.ChangeAsync(c.Caller(), new(projectId), new(id), null, input.Name, input.Archived,
                c.Expected(), t), c.Expected() + 1));
        item.MapPost("/schema-versions", async (Guid projectId, Guid id, ColumnInput input, HttpContext c,
            IDataService d, CancellationToken t) =>
            c.Reply(await d.ChangeAsync(c.Caller(), new(projectId), new(id), input.Define(), null, null,
                c.Expected(), t), c.Expected() + 1));
        item.MapGet("/rows", async (Guid projectId, Guid id, HttpContext c, IDataService d,
            CancellationToken t) =>
        {
            var (cursor, limit) = c.Window();
            return await d.RowsAsync(c.Caller(), new(projectId), new(id), null,
                c.Request.Query["search"].ToString(), c.Request.Query["sort"] != "asc", cursor, limit, t);
        });
        item.MapGet("/rows/{rowId:guid}", async (Guid projectId, Guid id, Guid rowId, HttpContext c,
            IDataService d, CancellationToken t) =>
        {
            var row = (await d.RowsAsync(c.Caller(), new(projectId), new(id), new(rowId), "", true, 0, 1,
                t)).SingleOrDefault() ?? throw new Rejection("not_found");
            return c.Reply(row, row.Revision);
        });
        item.MapPost("/rows", async (Guid projectId, Guid id, int schemaVersion, JsonElement input,
            HttpContext c, IDataService d, CancellationToken t) =>
        {
            var row = (await d.EditAsync(c.Caller(), new(projectId), new(id), null,
                new BatchInput(Guid.NewGuid(), schemaVersion, [input]).Parse(), 0, t))!;
            return c.Reply(row, 1, c.Request.Path + "/" + row.Id);
        }).Produces<Observation>(StatusCodes.Status201Created);
        item.MapPatch("/rows/{rowId:guid}", async (Guid projectId, Guid id, Guid rowId, int schemaVersion,
            JsonElement input, HttpContext c, IDataService d, CancellationToken t) =>
            c.Reply((await d.EditAsync(c.Caller(), new(projectId), new(id), new(rowId),
                new BatchInput(Guid.NewGuid(), schemaVersion, [input]).Parse(), c.Expected(), t))!,
                c.Expected() + 1));
        item.MapDelete("/rows/{rowId:guid}", async (Guid projectId, Guid id, Guid rowId, HttpContext c,
            IDataService d, CancellationToken t) =>
        {
            await d.EditAsync(c.Caller(), new(projectId), new(id), new(rowId), null, c.Expected(), t);
            return Results.Ok();
        });
        foreach (var validate in new[] { true, false })
            item.MapPost(validate ? "/imports/validate" : "/imports", (Guid projectId, Guid id,
                BatchInput input, HttpContext c, IDataService d, CancellationToken t) =>
            {
                if (c.Request.Query.Count != 0)
                    throw new Rejection("invalid_request");
                return d.ImportAsync(c.Caller(), new(projectId), new(id), input.Parse(), validate, t);
            });
        item.MapPost("/imports/reconcile", (Guid projectId, Guid id, Guid[] batches, HttpContext c,
            IDataService d, CancellationToken t) =>
            d.ReconcileAsync(c.Caller(), new(projectId), new(id),
                batches.Select(value => new BatchId(value)).ToArray(), t));
        item.MapGet("/imports/{batchId:guid}", async (Guid projectId, Guid id, Guid batchId, HttpContext c,
            IDataService d, CancellationToken t) =>
            (await d.HistoryAsync(c.Caller(), new(projectId), new(id), new(batchId), 0, 1, t)).Single());
        item.MapGet("/imports", (Guid projectId, Guid id, HttpContext c, IDataService d,
            bool? rejectedOnly, CancellationToken t) =>
            d.HistoryAsync(c.Caller(), new(projectId), new(id), null, c.Window().Cursor, c.Window().Limit,
                t, rejectedOnly == true));
    }
}

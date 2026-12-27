using System.Collections.Immutable;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Exposes the metric catalog and period queries.
/// </summary>
internal static class MetricRoutes
{
    /// <summary>
    /// Parses calendar filters and grouping fields.
    /// </summary>
    /// <param name="q">
    /// HTTP query parameters.
    /// </param>
    /// <returns>
    /// Metric query.
    /// </returns>
    internal static MetricQuery Query(IQueryCollection q) => new(DateOnly.ParseExact(q["from"].ToString(), "yyyy-MM-dd"), DateOnly.ParseExact(q["to"].ToString(), "yyyy-MM-dd"),
        q["interval"].FirstOrDefault() ?? "total", q["groupBy"].FirstOrDefault() is string key ? new(key) : null,
        q.Where(x => x.Key.StartsWith("filter.", StringComparison.Ordinal)).ToImmutableDictionary(x => x.Key["filter.".Length..], x => x.Value.ToString()));

    /// <summary>
    /// Maps the project metric resource.
    /// </summary>
    /// <param name="api">
    /// Versioned API.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var g = api.MapGroup("/projects/{projectId:guid}/metrics");
        g.MapGet("", async (Guid projectId, HttpContext c, IMetrics m, CancellationToken t) => c.Page(await m.ListAsync(c.Caller(), new(projectId), t)));
        g.MapGet("/{key}", async (Guid projectId, string key, int? version, HttpContext c, IMetrics m, CancellationToken t) =>
        {
            var metric = (await m.ListAsync(c.Caller(), new(projectId), t)).FirstOrDefault(x => x.Key.Value == key && (version == null || x.Version == version)) ?? throw new Rejection("not_found");
            return c.Reply(metric, metric.Version);
        });
        g.MapPost("", async (Guid projectId, Calculation input, HttpContext c, IMetrics m, CancellationToken t) =>
            c.Reply(await m.SaveAsync(c.Caller(), new(projectId), input, 0, t), 1, c.Request.Path + "/" + input.Key));
        g.MapPatch("/{key}", async (Guid projectId, string key, Calculation input, HttpContext c, IMetrics m, CancellationToken t) =>
            c.Reply(await m.SaveAsync(c.Caller(), new(projectId), input with
            {
                Key = new(key)
            }, c.Expected(), t), c.Expected() + 1));
        g.MapGet("/{key}/values", (Guid projectId, string key, int? version, HttpContext c, IMetrics m, CancellationToken t) =>
            m.QueryAsync(c.Caller(), new(projectId), new(key), version, Query(c.Request.Query), t));
    }
}

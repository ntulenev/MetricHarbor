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
    internal static MetricQuery Query(IQueryCollection q) => new(DateOnly.ParseExact(q["from"].ToString(),
        "yyyy-MM-dd"), DateOnly.ParseExact(q["to"].ToString(), "yyyy-MM-dd"),
        q["interval"].FirstOrDefault() ?? "total", q["groupBy"].FirstOrDefault() is string key ? new(key) :
            null,
        q.Where(x => x.Key.StartsWith("filter.", StringComparison.Ordinal) && x.Value.Count == 1)
            .ToImmutableDictionary(x => x.Key["filter.".Length..], x => x.Value.ToString()),
        AnyOf: Alternatives(q));

    private static ImmutableDictionary<string, ImmutableArray<string>>? Alternatives(IQueryCollection q)
    {
        var repeated = q.Where(x => x.Key.StartsWith("filter.", StringComparison.Ordinal) &&
            x.Value.Count > 1).ToImmutableDictionary(x => x.Key["filter.".Length..],
            x => x.Value.Select(value => value ?? string.Empty).Distinct(StringComparer.Ordinal)
                .Order(StringComparer.Ordinal).ToImmutableArray());
        return repeated.Count == 0 ? null : repeated;
    }

    /// <summary>
    /// Maps the project metric resource.
    /// </summary>
    /// <param name="api">
    /// Versioned API.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var g = api.MapGroup("/projects/{projectId:guid}/metrics");
        g.MapGet("", async (Guid projectId, Guid? dashboard, Guid? dataset, HttpContext c, IMetrics m,
            CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            var (items, edit) = await m.ListAsync(c.Caller(), new(projectId), t,
                dashboard is { } id ? new(id) : null, offset, limit,
                dataset is { } source ? new(source) : null);
            return items.Select(item => edit ? item : Published(item));
        });
        g.MapGet("/{key}", async (Guid projectId, string key, int? version, HttpContext c, IMetrics m,
            CancellationToken t) =>
        {
            var (items, edit) = await m.ListAsync(c.Caller(), new(projectId), t, limit: 1,
                key: new(key), version: version);
            var metric = items.FirstOrDefault(x => x.Key.Value == key && (version == null ||
                x.Version == version)) ?? throw new Rejection("not_found");
            return c.Reply(edit ? metric : Published(metric), metric.Version);
        });
        g.MapPost("/preview", (Guid projectId, Calculation input, HttpContext c, IMetrics m,
            CancellationToken t) =>
            m.PreviewAsync(c.Caller(), new(projectId), input, Query(c.Request.Query), t));
        g.MapPost("", async (Guid projectId, Calculation input, HttpContext c, IMetrics m,
            CancellationToken t) =>
            c.Reply(await m.SaveAsync(c.Caller(), new(projectId), input, 0, t), 1, c.Request.Path + "/" +
                input.Key)).Produces<MetricDefinition>(StatusCodes.Status201Created);
        g.MapPatch("/{key}", async (Guid projectId, string key, Calculation input, HttpContext c, IMetrics m,
            CancellationToken t) =>
            c.Reply(await m.SaveAsync(c.Caller(), new(projectId), input with
            {
                Key = new(key)
            }, c.Expected(), t), c.Expected() + 1));
        g.MapGet("/{key}/values", (Guid projectId, string key, int? version, HttpContext c, IMetrics m,
            CancellationToken t) =>
            m.QueryAsync(c.Caller(), new(projectId), new(key), version, Query(c.Request.Query), t));
    }
    /// <summary>
    /// Exposes only reporting dimensions and published metadata to readers.
    /// </summary>
    /// <param name="metric">
    /// Visible definition.
    /// </param>
    /// <param name="visitor">
    /// Whether to omit internal attribution.
    /// </param>
    /// <returns>
    /// A transport view without ingestion settings.
    /// </returns>
    internal static object Published(MetricDefinition metric, bool visitor = false)
    {
        var view = new Dictionary<string, object?>
        {
            ["id"] = metric.Id,
            ["key"] = metric.Key,
            ["name"] = metric.Name,
            ["version"] = metric.Version,
            ["aggregation"] = metric.Aggregation,
            ["unit"] = metric.Unit,
            ["precision"] = metric.Precision,
            ["dimensions"] = metric.Dimensions,
            ["freshnessHours"] = metric.FreshnessHours,
            ["schema"] = new
            {
                metric.Schema.TimeZone,
                fields = metric.Schema.Fields.Where(field => metric.Dimensions.Contains(field.Key))
                    .Select(field => new
                    {
                        field.Id,
                        field.Key,
                        field.Name,
                        field.Type,
                        allowed = visitor ? [] : field.Allowed
                    })
            }
        };
        if (!visitor)
        {
            view["goal"] = metric.Goal;
            view["owner"] = metric.Owner;
            view["description"] = metric.Description;
        }
        return view;
    }
}

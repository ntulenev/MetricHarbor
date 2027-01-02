using System.Collections.Immutable;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

using Microsoft.AspNetCore.WebUtilities;

namespace MetricHarbor;

/// <summary>
/// Exposes the metric catalog and period queries.
/// </summary>
internal static class MetricRoutes
{
    /// <summary>
    /// Parses calendar filters and grouping fields.
    /// </summary>
    /// <param name="request">
    /// Original query string and decoded HTTP parameters.
    /// </param>
    /// <param name="options">
    /// Additional scalar options supported by this operation.
    /// </param>
    /// <returns>
    /// Metric query.
    /// </returns>
    internal static MetricQuery Query(HttpRequest request, params string[] options)
    {
        foreach (var (name, values) in request.Query)
        {
            if (name.StartsWith(FILTER_PREFIX, StringComparison.OrdinalIgnoreCase))
            {
                if (values.Count > MetricDefinition.MAX_SELECTIONS)
                    throw new Rejection("invalid_request");
                continue;
            }
            if (values.Count != 1 || name is not ("from" or "to") && !options.Contains(name))
                throw new Rejection("invalid_request");
        }
        // QueryCollection combines differently cased keys. Check every occurrence before binding.
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var exact = new HashSet<string>(StringComparer.Ordinal);
        foreach (var parameter in new QueryStringEnumerable(request.QueryString.Value))
        {
            var name = parameter.DecodeName().ToString();
            if (!name.StartsWith(FILTER_PREFIX, StringComparison.OrdinalIgnoreCase))
                continue;
            if (!name.StartsWith(FILTER_PREFIX, StringComparison.Ordinal) ||
                name.Length == FILTER_PREFIX.Length || !seen.Add(name) && !exact.Contains(name))
                throw new Rejection("invalid_dimension");
            exact.Add(name);
        }
        var q = request.Query;
        return new(DateOnly.ParseExact(q["from"].ToString(), "yyyy-MM-dd"),
            DateOnly.ParseExact(q["to"].ToString(), "yyyy-MM-dd"),
            q["interval"].FirstOrDefault() ?? "total",
            q["groupBy"].FirstOrDefault() is string key ? new(key) : null,
            q.Where(x => exact.Contains(x.Key) && x.Value.Count == 1)
                .ToImmutableDictionary(x => x.Key[FILTER_PREFIX.Length..], x => x.Value.ToString()),
            AnyOf: Alternatives(q));
    }

    private static ImmutableDictionary<string, ImmutableArray<string>>? Alternatives(IQueryCollection q)
    {
        var repeated = q.Where(x => x.Key.StartsWith(FILTER_PREFIX, StringComparison.Ordinal) &&
            x.Value.Count > 1).ToImmutableDictionary(x => x.Key[FILTER_PREFIX.Length..],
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
        api.MapPost("/portfolio/read", async (PortfolioRequest input, HttpContext c, IMetrics metrics,
            CancellationToken t) =>
        {
            if (c.Request.Query.Count != 0)
                throw new Rejection("invalid_request");
            var rows = await metrics.PortfolioAsync(c.Caller(), input, t);
            return new
            {
                rows = rows.Select(r => new
                {
                    r.Selection,
                    r.Revision,
                    r.Source,
                    r.Total,
                    r.Days,
                    r.QualityVerified,
                    r.MissingInputs,
                    r.QualityState,
                    r.MonitoredFrom,
                    inputDifference = r.InputDifference(rows[0].Definition),
                    definition = ReaderDefinition.From(r.Definition),
                    r.Definition.Schema.Grain
                }),
                combined = PortfolioTotal.Combine(rows, input.Disjoint)
            };
        });
        api.MapGet("/projects/{projectId:guid}/metric-discovery",
            (Guid projectId, string? search, HttpContext c, IMetrics metrics, CancellationToken t) =>
                DiscoverAsync(c.Caller(), projectId, search, c, metrics, t));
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
            m.PreviewAsync(c.Caller(), new(projectId), input, Query(c.Request, "interval", "groupBy"), t));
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
            m.QueryAsync(c.Caller(), new(projectId), new(key), version,
                Query(c.Request, "interval", "groupBy", "version"), t));
    }
    /// <summary>
    /// Builds a compact, audience-specific catalog without returning dataset schemas.
    /// </summary>
    /// <param name="actor">
    /// Current caller.
    /// </param>
    /// <param name="project">
    /// Project in the current audience.
    /// </param>
    /// <param name="search">
    /// Optional search text.
    /// </param>
    /// <param name="context">
    /// Request with pagination controls.
    /// </param>
    /// <param name="metrics">
    /// Authorized catalog.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Visible metadata and publication references.
    /// </returns>
    internal static async Task<object[]> DiscoverAsync(Actor actor, Guid project, string? search,
        HttpContext context, IMetrics metrics, CancellationToken token)
    {
        var (offset, limit) = context.Window();
        var matches = await metrics.DiscoverAsync(actor, new(project), search, offset, limit, token);
        return matches.Select(entry =>
        {
            var m = entry.Metric;
            var result = new Dictionary<string, object?>
            {
                ["key"] = m.Key,
                ["name"] = m.Name,
                ["version"] = m.Version,
                ["current"] = entry.Current,
                ["category"] = m.Category,
                ["unit"] = m.Unit,
                ["precision"] = m.Precision,
                ["aggregation"] = m.Aggregation,
                ["grain"] = m.Schema.Grain,
                ["timeZone"] = m.Schema.TimeZone,
                ["dimensions"] = m.Schema.Fields.Where(field => m.Dimensions.Contains(field.Key))
                    .Select(field => new { field.Name, field.Key, field.Type }),
                ["freshnessHours"] = m.FreshnessHours,
                ["delivered"] = entry.Delivered,
                ["publications"] = entry.Publications
            };
            if (actor.Channel != "public")
            {
                result["owner"] = m.Owner;
                result["goal"] = m.Goal;
            }
            return (object)result;
        }).ToArray();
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
        if (!visitor)
            return ReaderDefinition.From(metric);
        var view = new Dictionary<string, object?>
        {
            ["id"] = metric.Id,
            ["key"] = metric.Key,
            ["name"] = metric.Name,
            ["category"] = metric.Category,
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
                        allowed = Array.Empty<string>()
                    })
            }
        };
        return view;
    }

    private const string FILTER_PREFIX = "filter.";
}

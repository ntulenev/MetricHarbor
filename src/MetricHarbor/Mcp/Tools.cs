using System.Collections.Immutable;
using System.Text.Json;
using System.Text.Json.Nodes;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;
using MetricHarbor.Transport;

using ModelContextProtocol.Protocol;

namespace MetricHarbor;

/// <summary>
/// Publishes disjoint tool catalogs for the two protected HTTP resources.
/// </summary>
internal static class Tools
{
    /// <summary>
    /// Builds tool schemas for the requested resource.
    /// </summary>
    /// <param name="context">
    /// Authenticated HTTP request.
    /// </param>
    /// <returns>
    /// Advertised tools.
    /// </returns>
    internal static ListToolsResult List(HttpContext context)
    {
        var tools = new List<Tool>();
        void Add(string name, string description, string required, string optional = "")
        {
            var fields = new Dictionary<string, object>();
            foreach (var key in ("projectId " + required + " " + optional).Split(' ',
                StringSplitOptions.RemoveEmptyEntries))
                fields[key] = key switch
                {
                    "publication" => new { type = "integer", minimum = 1 },
                    "proposal" => ProposalSchema.Definition(),
                    "rows" => new
                    {
                        type = "array",
                        items = new
                        {
                            type = "object"
                        },
                        minItems = 1,
                        maxItems = ImportBatch.MAX_BATCH_ROWS
                    },
                    "filters" => new
                    {
                        type = "object",
                        additionalProperties = new
                        {
                            oneOf = new object[]
                            {
                                new { type = "string" },
                                new
                                {
                                    type = "array",
                                    items = new { type = "string" },
                                    minItems = 1,
                                    maxItems = MetricDefinition.MAX_SELECTIONS
                                }
                            }
                        }
                    },
                    "schemaVersion" or "version" => new { type = "integer", minimum = 1 },
                    "cursor" => new { type = "integer", minimum = 0 },
                    "limit" => new { type = "integer", minimum = 1, maximum = 200 },
                    "from" or "to" => new { type = "string", format = "date" },
                    "interval" => new
                    {
                        type = "string",
                        @enum = new[] { "total", "day", "week", "month",
                        "hour" }
                    },
                    _ when key.EndsWith("Id", StringComparison.Ordinal) => new
                    {
                        type = "string",
                        format =
                        "uuid"
                    },
                    _ => new { type = "string" }
                };
            var schema = new
            {
                type = "object",
                properties = fields,
                required = ("projectId " + required).Split(' ', StringSplitOptions.RemoveEmptyEntries),
                additionalProperties = false
            };
            tools.Add(new Tool
            {
                Name = name,
                Description = description,
                InputSchema =
                JsonSerializer.SerializeToElement(schema)
            });
        }
        if (context.Request.Path.StartsWithSegments("/mcp/author"))
        {
            Add("list_authoring_metrics", "List published pins and dimensions in the grant.",
                "", "cursor limit");
            Add("validate_dashboard_proposal", "Validate up to 16 widgets and return the resolved layout. " +
                "Omit layout for automatic placement. Explanations stay member-only.", "proposal");
            Add("submit_dashboard_proposal", "Submit a new design for editor review. " +
                "Reuse the request ID for identical retries.", "requestId proposal");
        }
        else if (context.Request.Path.StartsWithSegments("/mcp/admin"))
        {
            Add("get_dataset_schema", "Read ingestion fields and key.", "datasetId");
            Add("validate_batch", "Preview full-row upserts without reserving the batch ID. " +
                "Only validationBasis forecast predicts changes. Receipt counts are historical. " +
                "Check currentSchemaVersion. Omitted optional fields are cleared.",
                "datasetId batchId schemaVersion rows");
            Add("upsert_rows", "Submit complete rows. Keep unchanged fields. " +
                "Omitted or null optional fields clear existing values.",
                "datasetId batchId schemaVersion rows");
            Add("get_import_status", "Read an authorized import receipt.", "datasetId batchId");
        }
        else
        {
            Add("get_dashboard_context", "Read visible text and events for a published revision.",
                "dashboardId publication");
            Add("list_dashboards", "List published dashboards.", "", "cursor limit");
            Add("list_metrics", "List published metric versions.", "", "cursor limit");
            Add("describe_metric", "Read a published definition.", "metricKey", "version");
            Add("query_metric", "Read values from inclusive start to exclusive end.", "metricKey from to",
                "version interval groupBy filters");
            Add("get_widget_data", "Read the published widget with its original definition.",
                "dashboardId widgetId from to", "filters");
        }
        return new ListToolsResult { Tools = tools };
    }

    /// <summary>
    /// Dispatches an SDK call to the same use cases used by REST.
    /// </summary>
    /// <param name="context">
    /// Request context.
    /// </param>
    /// <param name="call">
    /// Invocation.
    /// </param>
    /// <param name="data">
    /// Data operations.
    /// </param>
    /// <param name="metrics">
    /// Published metrics.
    /// </param>
    /// <param name="boards">
    /// Dashboard projection.
    /// </param>
    /// <param name="proposals">
    /// Restricted authoring operations.
    /// </param>
    /// <param name="token">
    /// Request lifetime.
    /// </param>
    /// <returns>
    /// Structured result or safe failure.
    /// </returns>
    internal static async Task<CallToolResult> CallAsync(HttpContext context, CallToolRequestParams call,
        IDataService data, IMetrics metrics, IBoards boards, IProposals proposals, CancellationToken token)
    {
        try
        {
            var tool = List(context).Tools.SingleOrDefault(t => t.Name == call.Name) ??
                throw new Rejection("forbidden");
            var arguments = call.Arguments ?? throw new Rejection("invalid_request");
            JsonElement Get(string key)
            {
                return arguments.TryGetValue(key, out var v) ? v : throw new Rejection("invalid_request");
            }

            string Text(string key)
            {
                return Get(key).GetString() ?? throw new Rejection("invalid_request");
            }

            int? Number(string key)
            {
                return arguments.TryGetValue(key, out var v) ? v.GetInt32() : null;
            }

            var schema = tool.InputSchema;
            if (schema.GetProperty("required").EnumerateArray().Any(k =>
                !arguments.ContainsKey(k.GetString()!)) ||
                arguments.Keys.Any(k => !schema.GetProperty("properties").TryGetProperty(k, out _)))
                throw new Rejection("invalid_request");
            var admin = context.Request.Path.StartsWithSegments("/mcp/admin");
            var actor = context.Caller() with
            {
                Channel = context.Request.Path.StartsWithSegments("/mcp/author") ? "author" :
                    admin ? "mcp" : "client"
            };
            var p = new ProjectId(Get("projectId").GetGuid());
            DatasetId Dataset()
            {
                return new(Get("datasetId").GetGuid());
            }

            MetricQuery Query()
            {
                var singles = ImmutableDictionary.CreateBuilder<string, string>();
                var alternatives = ImmutableDictionary.CreateBuilder<string, ImmutableArray<string>>();
                if (arguments.ContainsKey("filters"))
                {
                    foreach (var filter in Get("filters").EnumerateObject())
                    {
                        if (singles.ContainsKey(filter.Name) || alternatives.ContainsKey(filter.Name))
                            throw new Rejection("invalid_request");
                        if (filter.Value.ValueKind == JsonValueKind.String)
                        {
                            singles.Add(filter.Name, filter.Value.GetString()!);
                            continue;
                        }
                        if (filter.Value.ValueKind != JsonValueKind.Array ||
                            filter.Value.GetArrayLength() is < 1 or > MetricDefinition.MAX_SELECTIONS)
                            throw new Rejection("invalid_request");
                        var values = filter.Value.EnumerateArray().Select(value =>
                            value.GetString() ?? throw new Rejection("invalid_request"))
                            .Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal)
                            .ToImmutableArray();
                        if (filter.Value.GetArrayLength() == 1)
                            singles.Add(filter.Name, values[0]);
                        else
                            alternatives.Add(filter.Name, values);
                    }
                }
                return new(DateOnly.ParseExact(Text("from"), "yyyy-MM-dd"),
                    DateOnly.ParseExact(Text("to"), "yyyy-MM-dd"),
                    arguments.ContainsKey("interval") ? Text("interval") : "total",
                    arguments.ContainsKey("groupBy") ? new(Text("groupBy")) : null,
                    singles.ToImmutable(),
                    AnyOf: alternatives.Count == 0 ? null : alternatives.ToImmutable());
            }

            var cursor = Number("cursor") ?? 0;
            var limit = Number("limit") ?? 50;
            if (Number("version") < 1 || Number("schemaVersion") < 1 || cursor < 0 || limit is < 1 or > 200)
                throw new Rejection("invalid_request");
            async Task<object> ProposeAsync()
            {
                var id = call.Name == "submit_dashboard_proposal" ?
                    new ProposalId(Get("requestId").GetGuid()) : null;
                var (design, state) = await proposals.ProposeAsync(actor, p, id,
                    ProposalReader.Read(Get("proposal")), token);
                return new
                {
                    requestId = id,
                    state,
                    widgets = design.Widgets.Select(w => new { w.Title, w.Type, w.Layout })
                };
            }
            object result = call.Name switch
            {
                "list_authoring_metrics" => new
                {
                    items = (await proposals.MetricsAsync(actor, p, cursor, limit, token)).Select(m =>
                        new
                        {
                            m.Key,
                            m.Version,
                            m.Name,
                            m.Unit,
                            m.Aggregation,
                            m.Dimensions,
                            m.Schema.Grain,
                            m.Schema.TimeZone,
                            hasGoal = m.Goal != null
                        })
                },
                "validate_dashboard_proposal" or "submit_dashboard_proposal" => await ProposeAsync(),
                "get_dashboard_context" => DashboardContext.Read(
                    (await boards.ListAsync(actor, p, false, token, new(Get("dashboardId").GetGuid())))
                        .SingleOrDefault() ?? throw new Rejection("not_found"),
                    Get("publication").GetInt64()),
                "list_dashboards" => new
                {
                    items = await boards.ListAsync(actor, p, false, token, offset: cursor, limit: limit)
                },
                "list_metrics" => new
                {
                    items = (await metrics.ListAsync(actor, p,
                    token)).Items.Skip(cursor).Take(limit).Select(m => MetricRoutes.Published(m))
                },
                "describe_metric" => MetricRoutes.Published((await metrics.ListAsync(actor, p,
                    token)).Items.FirstOrDefault(m => m.Key.Value == Text("metricKey") &&
                    (Number("version") == null || m.Version == Number("version"))) ??
                    throw new Rejection("not_found")),
                "query_metric" => await metrics.QueryAsync(actor, p, new(Text("metricKey")),
                    Number("version"), Query(), token),
                "get_widget_data" => await boards.WidgetAsync(actor, p, new(Get("dashboardId").GetGuid()),
                    new(Get("widgetId").GetGuid()), Query(), token),
                "get_dataset_schema" => await data.GetAsync(actor, p, Dataset(), token),
                "get_import_status" => (await data.HistoryAsync(actor, p, Dataset(),
                    new(Get("batchId").GetGuid()), 0, 1, token)).Single(),
                "validate_batch" or "upsert_rows" => await data.ImportAsync(actor, p, Dataset(),
                    new BatchInput(Get("batchId").GetGuid(), Get("schemaVersion").GetInt32(),
                        [.. Get("rows").EnumerateArray()]).Parse(), call.Name == "validate_batch", token),
                _ => throw new Rejection("forbidden")
            };
            return Response(result, false);
        }
        catch (Rejection e)
        {
            return Response(new
            {
                code = e.Code,
                row = e.Row,
                field = e.Field,
                issues = e.Issues
            }, true);
        }
        catch (Exception e) when (e is FormatException or InvalidOperationException or JsonException)
        {
            return Response(new
            {
                code = "invalid_request"
            }, true);
        }
    }

    private static CallToolResult Response(object result, bool error)
    {
        Operations.ToolCalls.Add(1, new KeyValuePair<string, object?>("outcome", error ? "error" : "ok"));
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        Wire.Configure(options);
        var node = JsonSerializer.SerializeToElement(result, options);
        return new CallToolResult
        {
            IsError = error,
            StructuredContent = node,
            Content =
            [new TextContentBlock { Text = node.GetRawText() }]
        };
    }
}

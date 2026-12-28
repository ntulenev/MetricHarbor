using MetricHarbor.Models;

using Microsoft.OpenApi;

namespace MetricHarbor;

/// <summary>
/// Describes the shared wire conventions implemented by HTTP helpers and role-aware projections.
/// </summary>
internal static class ApiContract
{
    /// <summary>
    /// Completes the generated operation metadata for the authenticated versioned API.
    /// </summary>
    /// <param name="document">
    /// The document generated from the current host's route definitions.
    /// </param>
    internal static void Describe(OpenApiDocument document)
    {
        const string BEARER = "Bearer";
        var parts = document.Components ??= new();
        parts.SecuritySchemes = new Dictionary<string, IOpenApiSecurityScheme>
        {
            [BEARER] = new OpenApiSecurityScheme
            {
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                Description = "Token for the API resource. See /.well-known/oauth-protected-resource/api."
            }
        };
        parts.Schemas ??= new Dictionary<string, IOpenApiSchema>();
        parts.Schemas["ApiProblem"] = Problem();
        parts.Schemas["PublishedMetric"] = PublishedMetric();
        parts.Responses ??= new Dictionary<string, IOpenApiResponse>();
        foreach (var status in _errors)
        {
            parts.Responses["Error" + status] = new OpenApiResponse
            {
                Description = Microsoft.AspNetCore.WebUtilities.ReasonPhrases.GetReasonPhrase(status),
                Content = Content(new OpenApiSchemaReference("ApiProblem", document),
                    "application/problem+json")
            };
        }
        foreach (var (path, item) in document.Paths)
        {
            const string PREFIX = "/api/v1/";
            if (!path.StartsWith(PREFIX, StringComparison.Ordinal) || item.Operations == null)
                continue;
            foreach (var (method, op) in item.Operations)
            {
                op.Security = [new OpenApiSecurityRequirement
                {
                    [new OpenApiSecuritySchemeReference(BEARER, document)] = []
                }];
                DescribeOperation(document, path[PREFIX.Length..], method, op);
            }
        }
    }

    private static void DescribeOperation(OpenApiDocument doc, string path, HttpMethod method,
        OpenApiOperation op)
    {
        var segments = path.Split('/');
        var resource = segments.Length > 2 ? segments[2] : segments[0];
        var leaf = segments[^1];
        var get = method == HttpMethod.Get;
        var list = get && leaf is "users" or "members" or "projects" or "audit" or "datasets"
            or "metrics" or "dashboards" or "integrations" or "rows" or "imports";
        var calculation = leaf is "values" or "data" or "preview" or "series";
        var revision = method == HttpMethod.Put || method == HttpMethod.Patch ||
            method == HttpMethod.Delete ||
            method == HttpMethod.Post && (leaf is "archive" or "restore" or "revoke" or "publish" or
                "schema-versions"
            or "{replacement}" || resource == "dashboards" && leaf == "preview");
        if (revision)
            Parameter(op, "If-Match", "Quoted revision returned in ETag.", true, null,
                ParameterLocation.Header);
        if (list)
        {
            Parameter(op, "cursor", "Zero-based offset, default 0.", false, "int32");
            Parameter(op, "limit", "Page size from 1 to 200, default 50.", false, "int32");
        }
        if (get && leaf == "users" && segments.Length > 1)
            Parameter(op, "id", "Exact active invitee lookup. Omit for current members.", false, "uuid");
        if (get && leaf is "audit" or "rows")
            Parameter(op, "search", "Literal search text.");
        if (get && leaf == "rows")
            Parameter(op, "sort", "Observation time order, asc or desc. Default desc.");
        if (calculation || leaf == "audit")
        {
            Parameter(op, "from", "First included day.", calculation, "date");
            Parameter(op, "to", "First excluded day.", calculation, "date");
        }
        if (calculation)
        {
            op.Description = "Supply exact dimensions as filter.<key>=<value>, one parameter per key.";
            if (resource == "metrics")
            {
                Parameter(op, "groupBy", "Dimension key.");
                Parameter(op, "interval", "total, hour, day, week or month.");
            }
        }
        if (resource == "workspace")
        {
            var action = segments[3];
            op.OperationId = "workspace-" + action;
            op.Description = "Roles " + WorkspaceAction.Roles(action, !get) + ". " +
                (get || action is "history" or "find-rows" or "inspect" ? "Read-only." :
                    "Reuse the request UUID with identical parameters for an idempotent retry.") +
                " Additional grant, ownership and state checks apply. See docs/api.md.";
            if (!get)
            {
                op.RequestBody = new OpenApiRequestBody
                {
                    Required = true,
                    Content = Content(WorkspaceRequest(action))
                };
            }
        }
        var responses = op.Responses ??= new();
        var created = responses.ContainsKey("201");
        var code = created ? "201" : "200";
        if (responses.TryGetValue(code, out var success) && success is OpenApiResponse response)
        {
            var schema = leaf == "series" ? null : resource == "workspace" ? WorkspaceResponse(segments[3]) :
                ResultSchema(doc, resource, leaf, get, list, method);
            if (schema != null && (!list || resource is "metrics" or "members"))
                response.Content = Content(schema);
            if (created || revision || get && !list && resource is not ("me" or "workspace") &&
                !calculation && leaf != "{batchId}"
                || get && leaf == "members")
            {
                if (!(method == HttpMethod.Delete && leaf == "{rowId}"))
                    Header(response, "ETag", "Quoted resource revision.");
            }
            if (created)
                Header(response, "Location", "Address of the created resource.");
        }
        foreach (var status in _errors)
            responses[status.ToString(System.Globalization.CultureInfo.InvariantCulture)] =
                new OpenApiResponseReference("Error" + status, doc);
    }

    private static IOpenApiSchema? ResultSchema(OpenApiDocument doc, string resource, string leaf,
        bool get, bool list, HttpMethod method)
    {
        if (leaf is "values" or "data" or "preview" or "imports" or "validate" or "{batchId}")
            return null;
        if (resource == "metrics" && get)
        {
            var metric = new OpenApiSchema
            {
                AnyOf = [new OpenApiSchemaReference("MetricDefinition", doc),
                    new OpenApiSchemaReference("PublishedMetric", doc)],
                Description =
                    "Editors receive the full definition. Viewers receive published dimensions only."
            };
            return list ? ArrayOf(metric) : metric;
        }
        if (leaf == "members")
            return ArrayOf(new OpenApiSchemaReference("Member", doc));
        if (leaf == "{replacement}")
            return ObjectOf(("revision", Integer()));
        if (leaf == "anonymous-viewer")
            return ObjectOf(("revision", Integer()), ("anonymousViewer", new()
            {
                Type = JsonSchemaType.Boolean
            }),
                ("publicAddress", new()
                {
                    Type = JsonSchemaType.String | JsonSchemaType.Null,
                    Format = "uuid"
                }));
        var name = resource switch
        {
            "projects" when get => "ProjectInfo",
            "members" or "archive" or "restore" or "projects" => "Project",
            "users" => "Account",
            "datasets" when leaf == "{rowId}" && method == HttpMethod.Delete => null,
            "datasets" when leaf is "rows" or "{rowId}" => "Observation",
            "datasets" => "Dataset",
            "metrics" => "MetricDefinition",
            "integrations" => "IntegrationGrant",
            "dashboards" => "Dashboard",
            _ => null
        };
        return name == null ? null : new OpenApiSchemaReference(name, doc);
    }

    private static OpenApiSchema PublishedMetric()
    {
        var field = ObjectOf(("id", Text("uuid")), ("key", Text()), ("name", Text()), ("type", Text()));
        var schema = ObjectOf(("timeZone", Text()), ("fields", ArrayOf(field)));
        return ObjectOf(("id", Text("uuid")), ("key", Text()), ("name", Text()), ("version", Integer()),
            ("unit", Text()), ("aggregation", Text()), ("precision", Integer()), ("schema", schema),
            ("owner", Text()), ("description", Text()), ("dimensions", ArrayOf(Text())),
            ("freshnessHours", new()
            {
                Type = JsonSchemaType.Integer | JsonSchemaType.Null
            }));
    }

    private static OpenApiSchema Problem()
    {
        var error = ObjectOf(("row", new()
        {
            Type = JsonSchemaType.Integer | JsonSchemaType.Null
        }),
            ("field", new()
            {
                Type = JsonSchemaType.String | JsonSchemaType.Null
            }));
        return ObjectOf(("title", Text()), ("status", Integer()), ("code", Text()),
            ("traceId", Text()), ("errors", ArrayOf(error)));
    }

    private static OpenApiSchema WorkspaceRequest(string action)
    {
        return action switch
        {
            "grant-backup" or "revoke-backup" or "cancel" or "verify" or "retry" or
                "expire" => RequiredFields(
                ("id", Text("uuid"), true)),
            "configuration" => RequiredFields(
                ("dashboard", Text("uuid"), false)),
            "backup" => ObjectOf(),
            "schedule" => RequiredFields(
                ("days", Integer(), true)),
            "recover" => RequiredFields(
                ("id", Text("uuid"), true),
                ("slug", Text(), true),
                ("name", Text(), true)),
            "history" => RequiredFields(
                ("dashboard", Text("uuid"), true),
                ("before", Integer(), false)),
            "revoke-selected" => RequiredFields(
                ("grants", ArrayOf(Selection(false)), true)),
            "expect" => RequiredFields(
                ("dataset", Text("uuid"), true),
                ("owner", Text("uuid"), false),
                ("hours", Integer(), true)),
            "label-field" => RequiredFields(
                ("dataset", Text("uuid"), true),
                ("field", Text("uuid"), true),
                ("revision", Integer(), true),
                ("label", Text(), true)),
            "find-rows" => RequiredFields(
                ("dataset", Text("uuid"), true),
                ("row", Text("uuid"), false),
                ("batch", Text("uuid"), false),
                ("term", Text(), false),
                ("dimension", Text(), false),
                ("date", Text(), false),
                ("offset", Integer(), false)),
            "correct" => RequiredFields(
                ("dataset", Text("uuid"), true),
                ("field", Text(), true),
                ("changes", ArrayOf(Selection(true)), true),
                ("reason", Text(), true),
                ("stamp", Stamp(), true)),
            "undo" => RequiredFields(
                ("dataset", Text("uuid"), true),
                ("correction", Text("uuid"), true),
                ("reason", Text(), true)),
            "inspect" => RequiredFields(
                ("target", Text("uuid"), true),
                ("schema", Integer(), true),
                ("rows", ArrayOf(ObjectOf()), true)),
            "stage" => RequiredFields(
                ("target", Text("uuid"), true),
                ("schema", Integer(), true),
                ("rows", ArrayOf(ObjectOf()), true),
                ("job", Text("uuid"), true)),
            "template" => RequiredFields(
                ("target", Text("uuid"), true),
                ("schema", Integer(), true),
                ("mapping", ObjectOf(), true)),
            "begin-file" => RequiredFields(
                ("target", Text("uuid"), true),
                ("schema", Integer(), true),
                ("count", Integer(), true),
                ("stamp", Stamp(), true),
                ("file", Text(), false),
                ("chunks", ArrayOf(Text()), true)),
            "begin-migration" => RequiredFields(
                ("target", Text("uuid"), true),
                ("schema", Integer(), true),
                ("source", Text("uuid"), true),
                ("backup", Text("uuid"), true),
                ("count", Integer(), true),
                ("stamp", Stamp(), true),
                ("file", Text(), false),
                ("chunks", ArrayOf(Text()), true)),
            "pause-upload" or "resume-upload" or "cancel-upload" or "apply-file" or
                "compare" or "abandon" or "takeover" => RequiredFields(
                ("job", Text("uuid"), true)),
            "cutover" or "rollback" => RequiredFields(
                ("job", Text("uuid"), true),
                ("reason", Text(), true)),
            _ => throw new InvalidOperationException(action)
        };
    }

    private static OpenApiSchema WorkspaceResponse(string action)
    {
        return action switch
        {
            "access-review" => RequiredFields(
                ("members", ArrayOf(ObjectOf()), true),
                ("grants", ArrayOf(ObjectOf()), true)),
            "health" => RequiredFields(
                ("datasets", ArrayOf(ObjectOf()), true),
                ("owners", ArrayOf(ObjectOf()), true),
                ("changes", ArrayOf(ObjectOf()), true)),
            "backups" => RequiredFields(
                ("jobs", ArrayOf(ObjectOf()), true),
                ("operators", ArrayOf(Text("uuid")), true),
                ("canBackup", BooleanField(), true),
                ("schedule", NullableField(JsonSchemaType.Object), true),
                ("latest", NullableField(JsonSchemaType.Object), true),
                ("restored", NullableField(JsonSchemaType.String), true)),
            "migration-panel" => RequiredFields(
                ("jobs", ArrayOf(ObjectOf()), true),
                ("templates", ArrayOf(ObjectOf()), true),
                ("writers", Integer(), true),
                ("verified", NullableField(JsonSchemaType.String), true),
                ("impact", ArrayOf(ObjectOf()), true)),
            "grant-backup" or "revoke-backup" => RequiredFields(
                ("account", Text("uuid"), true)),
            "configuration" or "backup" or "cancel" or "verify" or "retry" or
                "expire" or "recover" or "expect" or "template" or "begin-file" or
                "begin-migration" or "pause-upload" or "resume-upload" or
                "cancel-upload" or "abandon" or "cutover" or "rollback" or "takeover" => RequiredFields(
                ("id", Text("uuid"), true)),
            "schedule" => RequiredFields(
                ("days", Integer(), true)),
            "history" => RequiredFields(
                ("items", ArrayOf(ObjectOf()), true)),
            "revoke-selected" => RequiredFields(
                ("revoked", Integer(), true)),
            "label-field" => RequiredFields(
                ("id", Text("uuid"), true),
                ("field", Text("uuid"), true),
                ("previous", Text(), true),
                ("label", Text(), true)),
            "find-rows" => RequiredFields(
                ("rows", ArrayOf(ObjectOf()), true),
                ("stamp", Stamp(), true)),
            "correct" or "undo" => RequiredFields(
                ("id", Text("uuid"), true),
                ("count", Integer(), true),
                ("reason", Text(), true)),
            "inspect" => RequiredFields(
                ("inserted", Integer(), true),
                ("changed", Integer(), true),
                ("unchanged", Integer(), true),
                ("stamp", Stamp(), true),
                ("chunk", Text(), true)),
            "stage" => RequiredFields(
                ("loaded", Integer(), true)),
            "apply-file" => RequiredFields(
                ("id", Text("uuid"), true),
                ("inserted", Integer(), true),
                ("changed", Integer(), true)),
            "compare" => RequiredFields(
                ("source", Report(), true),
                ("target", Report(), true),
                ("differences", Integer(), true)),
            _ => throw new InvalidOperationException(action)
        };
    }

    private static OpenApiSchema RequiredFields(
        params (string Name, OpenApiSchema Schema, bool Needed)[] fields)
    {
        var schema = ObjectOf([.. fields.Select(f => (f.Name, f.Schema))]);
        schema.Required = fields.Where(f => f.Needed).Select(f => f.Name).ToHashSet(StringComparer.Ordinal);
        return schema;
    }

    private static OpenApiSchema Selection(bool change)
    {
        var row = RequiredFields(("id", Text("uuid"), true), ("revision", Integer(), true));
        if (change)
        {
            row.Properties!["value"] = Text();
            row.Required!.Add("value");
        }
        return row;
    }

    private static OpenApiSchema Stamp() => new()
    {
        Type = JsonSchemaType.Array,
        MinItems = 3,
        MaxItems = 3,
        Items = new OpenApiSchema
        {
            Type = JsonSchemaType.Integer | JsonSchemaType.String | JsonSchemaType.Null
        },
        Description = "Revision, last change and last import. Echo the array without converting timestamps."
    };

    private static OpenApiSchema Report() => ObjectOf(("rows", Integer()),
        ("first", NullableField(JsonSchemaType.String)), ("last", NullableField(JsonSchemaType.String)),
        ("totals", NullableField(JsonSchemaType.Object)), ("groups", ArrayOf(ObjectOf())));

    private static OpenApiSchema BooleanField() => new() { Type = JsonSchemaType.Boolean };

    private static OpenApiSchema NullableField(JsonSchemaType type) => new()
    {
        Type = type | JsonSchemaType.Null
    };

    private static OpenApiSchema Integer() => new() { Type = JsonSchemaType.Integer };

    private static OpenApiSchema Text(string? format = null) => new()
    {
        Type = JsonSchemaType.String,
        Format =
        format
    };

    private static OpenApiSchema ArrayOf(IOpenApiSchema item) => new()
    {
        Type = JsonSchemaType.Array,
        Items =
        item
    };

    private static OpenApiSchema ObjectOf(params (string Name, OpenApiSchema Schema)[] fields) => new()
    {
        Type = JsonSchemaType.Object,
        Properties = fields.ToDictionary(x => x.Name, x => (IOpenApiSchema)x.Schema)
    };

    private static Dictionary<string, OpenApiMediaType> Content(IOpenApiSchema schema, string type =
        "application/json")
        => new()
        {
            [type] = new OpenApiMediaType { Schema = schema }
        };

    private static void Header(OpenApiResponse response, string name, string description)
    {
        response.Headers ??= new Dictionary<string, IOpenApiHeader>();
        response.Headers[name] = new OpenApiHeader { Description = description, Schema = Text() };
    }

    private static void Parameter(OpenApiOperation operation, string name, string meaning,
        bool required = false, string? format = null, ParameterLocation location = ParameterLocation.Query)
    {
        operation.Parameters ??= [];
        operation.Parameters.Add(new OpenApiParameter
        {
            Name = name,
            In = location,
            Description = meaning,
            Required = required,
            Schema = format == "int32" ? Integer() : Text(format)
        });
    }

    private static readonly int[] _errors = [400, 401, 403, 404, 409, 412, 413, 422, 428, 500];
}

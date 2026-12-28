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
        var calculation = leaf is "values" or "data" or "preview";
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
        var responses = op.Responses ??= new();
        var created = responses.ContainsKey("201");
        var code = created ? "201" : "200";
        if (responses.TryGetValue(code, out var success) && success is OpenApiResponse response)
        {
            var schema = ResultSchema(doc, resource, leaf, get, list, method);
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

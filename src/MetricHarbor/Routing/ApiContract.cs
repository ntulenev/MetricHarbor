using MetricHarbor.Models;

using MetricHarbor.Transport;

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
        // Nullable references already have a separate null branch. A shared scalar must
        // reject null even when its first occurrence was an optional property.
        foreach (var (name, definition) in parts.Schemas)
        {
            if (definition is OpenApiSchema closed &&
                name is nameof(PortfolioRequest) or nameof(PortfolioSelection) or nameof(BatchInput))
                closed.AdditionalPropertiesAllowed = false;
            if (name == nameof(BatchInput) && definition.Properties is { } fields)
            {
                fields["schemaVersion"] = new OpenApiSchema
                {
                    Type = JsonSchemaType.Integer,
                    Minimum = "1",
                    Description = "Current positive dataset schema version."
                };
                if (fields["rows"] is OpenApiSchema rows)
                {
                    rows.Items = DeliveryRow();
                    rows.MinItems = 1;
                    rows.MaxItems = ImportBatch.MAX_BATCH_ROWS;
                }
                if (fields["mode"] is OpenApiSchema mode)
                    mode.Enum = ["append", "upsert"];
            }
            if (name == nameof(PortfolioRequest) &&
                definition.Properties?["selections"] is OpenApiSchema selections)
            {
                selections.MinItems = 1;
                selections.MaxItems = PortfolioRequest.MAX_PROJECTS;
            }
            if (definition is OpenApiSchema scalar &&
                scalar.Type == (JsonSchemaType.String | JsonSchemaType.Null) &&
                (name.EndsWith("Id", StringComparison.Ordinal) ||
                    name.EndsWith("Key", StringComparison.Ordinal) || name == nameof(ProjectSlug)))
                scalar.Type = JsonSchemaType.String;
        }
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
            const string PUBLIC = "/public/v2/";
            var visitor = path.StartsWith(PUBLIC, StringComparison.Ordinal);
            if ((!visitor && !path.StartsWith(PREFIX, StringComparison.Ordinal)) || item.Operations == null)
                continue;
            foreach (var (method, op) in item.Operations)
            {
                if (visitor)
                {
                    op.Security = [];
                    DescribeOperation(document, path[PUBLIC.Length..], method, op, true);
                    continue;
                }
                op.Security = [new OpenApiSecurityRequirement
                {
                    [new OpenApiSecuritySchemeReference(BEARER, document)] = []
                }];
                DescribeOperation(document, path[PREFIX.Length..], method, op);
            }
        }
    }

    private static void DescribeOperation(OpenApiDocument doc, string path, HttpMethod method,
        OpenApiOperation op, bool visitor = false)
    {
        var segments = path.Split('/');
        var resource = segments.Length > 2 ? segments[2] : segments[0];
        var leaf = segments[^1];
        var get = method == HttpMethod.Get;
        var list = get && leaf is "users" or "members" or "projects" or "audit" or "datasets"
            or "metrics" or "dashboards" or "names" or "integrations" or "rows" or "imports" or "proposals";
        var extendHistory = method == HttpMethod.Post && resource == "quality" && leaf == "history";
        var template = resource == "dashboards" && segments.Contains("templates");
        var reviewPreview = resource == "reviews" && leaf == "preview";
        var calculation = leaf is "values" or "data" or "series" or "{field}" ||
            resource != "public-approvals" && !template && !reviewPreview && leaf == "preview" ||
            method == HttpMethod.Post && resource == "editions" && leaf == "{id}";
        var revision = method == HttpMethod.Put || method == HttpMethod.Patch ||
            method == HttpMethod.Delete ||
            method == HttpMethod.Post && (leaf is "archive" or "restore" or "revoke" or "publish" or
                "schema-versions"
            or "{replacement}" || resource == "editions" && leaf == "withdraw" ||
                resource == "dashboards" && leaf == "preview" && !template ||
                template && leaf == "apply" || reviewPreview ||
                resource == "proposals" && leaf == "review" || resource == "public-approvals");
        if (revision || extendHistory)
        {
            var revisionSource = template ? "Quoted audienceRevision from template preview." :
                reviewPreview ? "Quoted schedule revision. Use 1 for the first preview." :
                "Quoted revision returned in ETag.";
            Parameter(op, "If-Match", revisionSource, true, null, ParameterLocation.Header);
        }
        if (list || get && leaf is "portfolio" or "metric-discovery" ||
            resource == "editions" && leaf == "catalog" ||
            get && resource == "decisions" && leaf is "decisions" or "history" ||
            resource == "alerts" && leaf == "history" ||
            get && resource == "reviews" && leaf is "inbox" or "notifications" ||
            get && resource == "quality" && leaf is "issues" or "history")
        {
            Parameter(op, "cursor", "Zero-based offset, default 0.", false, "int32");
            Parameter(op, "limit", "Page size from 1 to 200, default 50.", false, "int32");
        }
        if (get && leaf == "projects")
            Parameter(op, "slug", "Exact project code within the visible directory.");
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
            op.Description = "Use lowercase filter.<key>=<value>. Repeat the exact key for alternatives.";
            if (resource == "metrics")
            {
                Parameter(op, "groupBy", "Dimension key.");
                Parameter(op, "interval", "total, hour, day, week or month.");
            }
        }
        if (leaf == "series" || leaf == "preview" && segments.Contains("pages"))
            op.Description += " Pass start (zero-based) and count (1–16) for a window in layout order.";
        if (visitor && leaf == "metrics")
            op.Description = "Only dimensions of visible widgets on the requested approved dashboard.";
        if (leaf == "anonymous-viewer")
            op.Description = "Emergency disable only. Enabling sharing requires public approvals.";
        if (resource == "public-approvals")
            op.Description = "Project administrator only. Review exact published revisions. " +
                "PUT replaces the entire set. An empty set retires the address.";
        if (resource == "public-approvals" && leaf == "metrics")
            op.Description = "Project administrator preview of the visitor catalog for one revision.";
        if (resource == "public-approvals" && leaf == "{field}")
            op.Description = "Project administrator preview of observed visitor choices. " +
                "This request does not grant access.";
        if (resource == "proposals")
            op.Description = leaf switch
            {
                "review" => "Revalidate the pending proposal and return a live private preview.",
                "proposals" => "List proposals as an editor or administrator.",
                _ => "Reject or adopt as a new draft using the reviewed audience revision."
            };
        if (resource == "views")
            op.Description = "Project members only. Personal selections remain private to their owner.";
        if (resource == "decisions")
            op.Description = "Editors and administrators only. Visible while the source is published. " +
                "Point is the zero-based index in the saved series. Due dates are inclusive. " +
                "Use assign with owner and due, or release, close or reopen without those fields.";
        if (resource == "editions")
            op.Description = leaf switch
            {
                "publish" => "Approve an editor draft. Missing or stale data requires a reason.",
                "withdraw" => "Withdraw the report from all readers.",
                "catalog" => "Search visible report summaries by overlapping [from,to) dates. " +
                    "Order by newest, oldest or period. Page requires dashboard.",
                "editions" => "Retained reports on this page. Drafts are visible to editors only.",
                _ when get => "Read the edition. With live=true, use its exact dates and version.",
                _ => "Capture with a caller-provided UUID. Creation returns 201 and Location. " +
                    "An identical retry returns 200. Repeat lowercase filter.<field UUID> for alternatives."
            };
        if (resource == "reviews")
            op.Description = leaf switch
            {
                "notifications" => "Private opt-in report updates for the signed-in member.",
                "capacity" => "Retention capacity and projected usage for the current project.",
                "{view}" => "Administrator only. Use If-Match 1 to begin. Enabling also requires " +
                    "viewRevision and publication from the reviewed team view.",
                _ => "Draft queue and schedules for editors and administrators."
            };
        if (resource == "alerts")
            op.Description = leaf switch
            {
                "subscriptions" or "{alias}" => "Project administrator notification settings.",
                "{board}" => "Members can read minimal transitions on published metric versions.",
                "rule" => "Administrator policy. Use revision 1 for a new watch.",
                "check" => "Evaluate the last completed dataset day as an editor or administrator.",
                _ => "Private monitor state for project editors and administrators."
            };
        if (resource == "portfolio" && leaf == "read")
            op.Description = "Member comparison across all groups. Use the JSON body only. " +
                "Query parameters and dashboard filters are rejected.";
        if (leaf == "reconcile")
            op.Description = "Editors and administrators can compare 1–50 batch IDs from one dataset. " +
                "Distinct keys are unavailable for runs containing accepted batches without key evidence.";
        if (resource == "quality")
        {
            op.Description = leaf switch
            {
                "events" => "Read authorized changes after cursor (default 0, limit 1–200). " +
                    "Requires an editor, administrator or scoped monitor grant.",
                "check" => "Check due and corrected periods as editor or administrator.",
                "history" when extendHistory => "Administrator only. Supply the current rule revision " +
                    "in If-Match and the first local date in from. Returns the number newly queued.",
                "rules" => "Read private delivery schedules as editor or administrator.",
                "{dataset}" => "Set a reporting rule as administrator. Use If-Match 1 on first save.",
                _ => "Private quality inbox for project editors and administrators."
            };
        }
        if (resource == "workspace")
        {
            var action = segments[3];
            op.OperationId = "workspace-" + action;
            op.Description = "Roles " + WorkspaceAction.Roles(action, !get) + ". " +
                (get || action is "history" or "find-rows" or "inspect" ? "Read-only." :
                    "Reuse the request UUID with identical parameters for an idempotent retry.") +
                " Invalid role or scope returns 403. Reusing an ID with changed inputs returns 409. " +
                    "A stale checkpoint returns 412. See docs/api.md.";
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
            if (get && leaf == "metric-discovery")
                schema = ArrayOf(DiscoveryItem());
            if (visitor && resource == "projects")
                schema = RequiredFields(("id", Text("uuid"), true), ("name", Text(), true),
                    ("role", Text(), true));
            var catalog = (visitor || resource == "public-approvals") && leaf == "metrics";
            if (catalog)
                schema = ArrayOf(new OpenApiSchemaReference("PublishedMetric", doc));
            if (schema != null && (!list || catalog || leaf == "metric-discovery" ||
                resource is "metrics" or "members"))
                response.Content = Content(schema);
            if (!visitor && !template && !reviewPreview && (created || revision || get && !list &&
                leaf is not ("portfolio" or "metric-discovery") &&
                resource is not ("me" or "workspace" or "quality" or "alerts" or "views" or "reviews") &&
                !calculation && leaf is not ("{batchId}" or "editions" or "catalog" or "decisions")
                && !(resource == "decisions" && leaf == "history")
                && resource != "sharing-inventory" || get && leaf == "members" ||
                resource == "views" && leaf == "{id}" ||
                resource == "editions" && leaf == "{id}"))
            {
                if (!(method == HttpMethod.Delete && leaf == "{rowId}"))
                    Header(response, "ETag", "Quoted resource revision.");
            }
            if (created)
                Header(response, "Location", "Address of the created resource.");
        }
        if (created && resource == "editions" && responses["200"] is OpenApiResponse replay)
            Header(replay, "ETag", "Quoted revision of the existing edition.");
        if (leaf == "anonymous-viewer")
            responses["410"] = new OpenApiResponse { Description = "Project-wide sharing retired." };
        foreach (var status in _errors.Where(code => !visitor || code is 400 or 404 or 412 or 422 or 500))
            responses[status.ToString(System.Globalization.CultureInfo.InvariantCulture)] =
                new OpenApiResponseReference("Error" + status, doc);
    }

    private static IOpenApiSchema? ResultSchema(OpenApiDocument doc, string resource, string leaf,
        bool get, bool list, HttpMethod method)
    {
        if (leaf is "values" or "data" or "preview" or "imports" or "validate" or "{batchId}" or
            "{field}" or "reconcile")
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
            "dashboards" when leaf == "context" => "DashboardContext",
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
            ("goal", new()
            {
                Type = JsonSchemaType.Object | JsonSchemaType.Null,
                Properties = new Dictionary<string, IOpenApiSchema>
                {
                    ["direction"] = Text(),
                    ["target"] = Text()
                }
            }),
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
                ("hours", Integer(), true),
                ("expected", RequiredFields(("owner", Text("uuid"), false), ("hours", Integer(), true)),
                    false)),
            "label-field" => RequiredFields(
                ("dataset", Text("uuid"), true),
                ("field", Text("uuid"), true),
                ("revision", Integer(), true),
                ("label", Text(), true)),
            "find-rows" => RequiredFields(
                ("dataset", Text("uuid"), true),
                ("row", Text("uuid"), false),
                ("cursor", Text("uuid"), false),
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
                ("collect", BooleanField(), false),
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
                ("repair", Text("uuid"), false),
                ("reviewedSchema", Integer(), false),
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
                ("members", ArrayOf(RequiredFields(("id", Text("uuid"), true), ("name", Text(), true),
                    ("role", Text(), true), ("blocked", BooleanField(), true),
                    ("last", NullableField(JsonSchemaType.String), true))), true),
                ("grants", ArrayOf(GrantInfo()), true)),
            "health" => RequiredFields(
                ("datasets", ArrayOf(RequiredFields(("id", Text("uuid"), true), ("name", Text(), true),
                    ("overdue", BooleanField(), true), ("hours", NullableField(JsonSchemaType.Integer), true),
                    ("owner_id", NullableField(JsonSchemaType.String), true))), true),
                ("owners", ArrayOf(RequiredFields(("id", Text("uuid"), true), ("name", Text(), true))), true),
                ("more", BooleanField(), true),
                ("changes", ArrayOf(RequiredFields(("id", Text("uuid"), true), ("field", Text(), true),
                    ("at", Text("date-time"), true), ("reason", Text(), true),
                    ("dataset_id", Text("uuid"), true),
                    ("reversed_at", NullableField(JsonSchemaType.String), true))), true)),
            "backups" => RequiredFields(
                ("jobs", ArrayOf(Job()), true),
                ("more", BooleanField(), true),
                ("operators", ArrayOf(Text("uuid")), true),
                ("canBackup", BooleanField(), true),
                ("schedule", NullableField(JsonSchemaType.Object), true),
                ("latest", NullableField(JsonSchemaType.Object), true),
                ("restored", NullableField(JsonSchemaType.String), true)),
            "migration-panel" => RequiredFields(
                ("jobs", ArrayOf(Job()), true),
                ("more", BooleanField(), true),
                ("moreImpact", BooleanField(), true),
                ("sourceRows", NullableField(JsonSchemaType.Integer), true),
                ("grants", ArrayOf(GrantInfo()), true),
                ("templates", ArrayOf(RequiredFields(("dataset_id", Text("uuid"), true),
                    ("schema_version", Integer(), true), ("settings", ObjectOf(), true))), true),
                ("writers", Integer(), true),
                ("verified", NullableField(JsonSchemaType.String), true),
                ("impact", ArrayOf(RequiredFields(("dataset_id", Text("uuid"), true),
                    ("metric_id", Text("uuid"), true), ("version", Integer(), true), ("code", Text(), true),
                    ("dashboard", NullableField(JsonSchemaType.String), true),
                    ("revision", NullableField(JsonSchemaType.Integer), true),
                    ("page", NullableField(JsonSchemaType.String), true),
                    ("widget", NullableField(JsonSchemaType.String), true),
                    ("draft", BooleanField(), true), ("published", BooleanField(), true))), true)),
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
                ("items", ArrayOf(RequiredFields(("revision", Integer(), true),
                    ("published", Text("date-time"), true), ("design", ObjectOf(), true))), true)),
            "revoke-selected" => RequiredFields(
                ("revoked", Integer(), true)),
            "label-field" => RequiredFields(
                ("id", Text("uuid"), true),
                ("field", Text("uuid"), true),
                ("previous", Text(), true),
                ("label", Text(), true)),
            "find-rows" => RequiredFields(
                ("rows", ArrayOf(RequiredFields(("id", Text("uuid"), true), ("payload", ObjectOf(), true),
                    ("observed_at", Text("date-time"), true), ("revision", Integer(), true),
                    ("batch_id", NullableField(JsonSchemaType.String), true))), true),
                ("stamp", Stamp(), true)),
            "correct" or "undo" => RequiredFields(
                ("id", Text("uuid"), true),
                ("count", Integer(), true),
                ("reason", Text(), true)),
            "inspect" => new OpenApiSchema
            {
                OneOf = [RequiredFields(("inserted", Integer(), true), ("changed", Integer(), true),
                    ("unchanged", Integer(), true), ("stamp", Stamp(), true), ("chunk", Text(), true)),
                    RequiredFields(("errors", ArrayOf(RequiredFields(("row", Integer(), true),
                        ("field", NullableField(JsonSchemaType.String), false),
                        ("code", Text(), true))), true))]
            },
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

    private static OpenApiSchema GrantInfo() => RequiredFields(
        ("id", Text("uuid"), true), ("profile", Text(), true), ("subject", Text(), true),
        ("revision", Integer(), false), ("expires", Text("date-time"), false),
        ("revoked", BooleanField(), false), ("dataset_id", NullableField(JsonSchemaType.String), false),
        ("last_used", NullableField(JsonSchemaType.String), false));

    private static OpenApiSchema Job() => RequiredFields(
        ("id", Text("uuid"), true), ("operation", Text(), true), ("stage", Text(), true),
        ("progress", Integer(), true), ("updated_at", Text("date-time"), true),
        ("options", ObjectOf(("target", Text("uuid")), ("count", Integer()), ("schema", Integer())), false),
        ("verified_at", NullableField(JsonSchemaType.String), false),
        ("last_verified_at", NullableField(JsonSchemaType.String), false),
        ("verification_failed_at", NullableField(JsonSchemaType.String), false),
        ("eligible", BooleanField(), false), ("takeover", BooleanField(), false),
        ("result", ObjectOf(("loaded", Integer()), ("position", Integer()), ("changed", Integer()),
            ("inserted", Integer()), ("differences", Integer()), ("source", Report()), ("target", Report()),
            ("project", Text("uuid"))), true));

    private static OpenApiSchema DeliveryRow()
    {
        var instant = Text("date-time");
        instant.Pattern = @"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$";
        var row = RequiredFields(("observedAt", instant, true));
        row.Description = "Use the current dataset schema for fields, key parts and required values.";
        row.AdditionalProperties = NullableField(JsonSchemaType.String | JsonSchemaType.Boolean |
            JsonSchemaType.Number);
        return row;
    }

    private static OpenApiSchema DiscoveryItem() => RequiredFields(
        ("key", Text(), true), ("name", Text(), true), ("version", Integer(), true),
        ("current", BooleanField(), true), ("category", NullableField(JsonSchemaType.String), false),
        ("unit", Text(), true), ("precision", Integer(), true), ("aggregation", Text(), true),
        ("grain", Text(), true), ("timeZone", Text(), true),
        ("dimensions", ArrayOf(RequiredFields(("name", Text(), true), ("key", Text(), true),
            ("type", Text(), true))), true),
        ("freshnessHours", NullableField(JsonSchemaType.Integer), false),
        ("delivered", NullableField(JsonSchemaType.String), false),
        ("publications", ArrayOf(RequiredFields(("dashboard", Text("uuid"), true),
            ("name", Text(), true))), true),
        ("owner", Text(), false), ("goal", NullableField(JsonSchemaType.Object), false));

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
        ("totals", NullableField(JsonSchemaType.Object)), ("groups", ArrayOf(RequiredFields(
            ("field", Text(), true), ("value", NullableField(JsonSchemaType.String), true),
            ("n", Integer(), true)))));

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
        if (operation.Parameters.Any(p => p.Name == name && p.In == location))
            return;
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

using System.Diagnostics;
using System.Text.Json;

using MetricHarbor.Abstractions;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;
using MetricHarbor.Transport;

using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace MetricHarbor;

/// <summary>
/// Shared HTTP mapping for identities, concurrency and domain refusals.
/// </summary>
internal static class HttpApi
{
    /// <summary>
    /// Derives the caller from validated claims.
    /// </summary>
    /// <param name="c">
    /// Current request.
    /// </param>
    /// <returns>
    /// Authenticated identity.
    /// </returns>
    internal static Actor Caller(this HttpContext c)
    {
        string Claim(string key)
        {
            return c.User.FindFirst(key)?.Value ?? throw new Rejection("unauthorized");
        }

        return new(Claim("iss"), Claim("sub"), c.User.FindFirst("name")?.Value ?? Claim("sub"),
            c.User.HasClaim("kind", "service"), c.User.Identity?.AuthenticationType == "demo" ? "demo" :
                c.Request.Path.StartsWithSegments("/mcp") ? "mcp" :
                c.Request.Headers.ContainsKey("Authorization") ? "rest" : "ui");
    }
    /// <summary>
    /// Reads a required optimistic concurrency header.
    /// </summary>
    /// <param name="c">
    /// Request context.
    /// </param>
    /// <returns>
    /// Expected revision.
    /// </returns>
    internal static long Expected(this HttpContext c)
    {
        var text = c.Request.Headers.IfMatch.ToString();
        if (string.IsNullOrEmpty(text))
            throw new Rejection("missing_revision");
        if (text.Length > 2 && text[0] == '"' && text[^1] == '"')
            text = text[1..^1];
        return long.TryParse(text, System.Globalization.NumberStyles.None, null, out var value) && value > 0
            ? value : throw new Rejection("invalid_request");
    }

    /// <summary>
    /// Adds a strong version and optional creation address.
    /// </summary>
    /// <param name="c">
    /// Request context.
    /// </param>
    /// <param name="body">
    /// Payload.
    /// </param>
    /// <param name="revision">
    /// Resource version.
    /// </param>
    /// <param name="location">
    /// New resource address.
    /// </param>
    /// <returns>
    /// JSON result.
    /// </returns>
    internal static IResult Reply(this HttpContext c, object body, long revision, string? location = null)
    {
        c.Response.Headers.ETag = $"\"{revision}\"";
        return location == null ? Results.Ok(body) : Results.Created(location, body);
    }
    /// <summary>
    /// Applies the API cursor and page size.
    /// </summary>
    /// <param name="c">
    /// Request context.
    /// </param>
    /// <param name="items">
    /// Ordered items.
    /// </param>
    /// <returns>
    /// Current page.
    /// </returns>
    internal static T[] Page<T>(this HttpContext c, IEnumerable<T> items)
    {
        var (cursor, limit) = c.Window();
        return items.Skip(cursor).Take(limit).ToArray();
    }
    /// <summary>
    /// Validates list boundaries.
    /// </summary>
    /// <param name="c">
    /// Request context.
    /// </param>
    /// <returns>
    /// Offset and size.
    /// </returns>
    internal static (int Cursor, int Limit) Window(this HttpContext c)
    {
        var q = c.Request.Query;
        if (!int.TryParse(q["cursor"].FirstOrDefault() ?? "0", out var offset) || offset < 0 ||
           !int.TryParse(q["limit"].FirstOrDefault() ?? "50", out var limit) || limit is < 1 or > 200)
            throw new Rejection("invalid_request");
        return (offset, limit);
    }
    /// <summary>
    /// Maps safe application errors without disclosing exception text.
    /// </summary>
    /// <param name="c">
    /// Request context.
    /// </param>
    /// <param name="next">
    /// Remaining pipeline.
    /// </param>
    /// <param name="logger">
    /// Host logger for safe error metadata.
    /// </param>
    /// <returns>
    /// Completion of the response.
    /// </returns>
    internal static async Task ErrorsAsync(HttpContext c, RequestDelegate next, ILogger<Program> logger)
    {
        ArgumentNullException.ThrowIfNull(logger);
        var started = Stopwatch.GetTimestamp();
        var route = (c.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText ?? "unmapped";
        var trace = Activity.Current?.TraceId.ToString() ?? c.TraceIdentifier;
        c.Response.Headers["X-Trace-Id"] = trace;
        if (c.Request.Path.StartsWithSegments("/api/v1"))
        {
            c.Response.OnStarting(() =>
            {
                var ms = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
                var count = Operations.CommandCount();
                var pool = Operations.Duration(Operations.Pool);
                var locks = Operations.Duration(Operations.Locks);
                var database = Operations.Duration(Operations.Database);
                var timing = FormattableString.Invariant($"app;dur={ms:F1}, sql;desc=\"{count}\"");
                c.Response.Headers["Server-Timing"] = timing + FormattableString.Invariant(
                    $", pool;dur={pool:F1}, locks;dur={locks:F1}, db;dur={database:F1}");
                return Task.CompletedTask;
            });
        }
        try
        {
            await next(c);
        }
        catch (Exception ex) when (!c.Response.HasStarted && !c.RequestAborted.IsCancellationRequested)
        {
            var reason = ex as Rejection;
            var code = reason?.Code ?? (ex switch
            {
                AntiforgeryValidationException => "forbidden",
                BadHttpRequestException { StatusCode: 413 } => "too_large",
                BadHttpRequestException or JsonException or FormatException => "invalid_request",
                _ => "server_error"
            });
            var status = code switch
            {
                "invalid_request" => 400,
                "unauthorized" => 401,
                "forbidden" => 403,
                "not_found" => 404,
                "public_approval_required" => 410,
                "duplicate_key" or "archived" or "schema_conflict" or "batch_conflict" or "dependency" or
                    "last_admin" or "report_capacity" or "review_required" => 409,
                "stale_revision" => 412,
                "too_large" => 413,
                "missing_revision" => 428,
                "server_error" => 500,
                _ => 422
            };
            if (status == 500)
                logger.LogError("Request {TraceId} failed with {ErrorType}", trace,
                    ex.GetType().Name);
            await Results.Problem(statusCode: status, title: code.Replace('_', ' '),
                extensions: new Dictionary<string, object?>
                {
                    ["code"] = code,
                    ["traceId"] = trace,
                    ["errors"] = new[] { new { row = reason?.Row, field = reason?.Field } },
                    ["issues"] = reason?.Issues
                }).ExecuteAsync(c);
        }
        finally
        {
            var elapsed = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
            var status = c.RequestAborted.IsCancellationRequested ? 499 : c.Response.StatusCode;
            var commands = Operations.CommandCount();
            Operations.Commands.Record(commands, new KeyValuePair<string, object?>("route", route));
            System.Diagnostics.Activity.Current?.SetTag("harbor.commands", commands);
            Operations.Request.Record(elapsed, new("route", route), new("status", status));
            logger.LogInformation("Request {Trace} {Method} {Route} {Status} {Milliseconds}ms",
                trace, c.Request.Method, route, status, elapsed);
        }
    }

    /// <summary>
    /// Registers project administration and directory routes.
    /// </summary>
    /// <param name="api">
    /// Authenticated versioned API.
    /// </param>
    /// <param name="sharingAllowed">
    /// Whether this installation supports public projects.
    /// </param>
    /// <param name="tag">
    /// Running application version displayed in the portal.
    /// </param>
    internal static void Projects(RouteGroupBuilder api, bool sharingAllowed, string tag)
    {
        api.MapGet("/me", async (HttpContext c, IDirectoryService d, IAntiforgery csrf,
            IOptions<BrandingOptions> branding, CancellationToken t) =>
            new
            {
                tag,
                branding.Value.CompanyName,
                sharingAllowed,
                account = await d.MeAsync(c.Caller(), t),
                demo = c.Caller().Channel == "demo",
                csrf = csrf.GetAndStoreTokens(c).RequestToken
            });
        api.MapPost("/logout", async (HttpContext c) => await c.SignOutAsync("session"));
        api.MapGet("/users", async (HttpContext c, IDirectoryService d, CancellationToken t) =>
            c.Page(await d.UsersAsync(c.Caller(), null, t)));
        api.MapPatch("/users/{id:guid}", async (Guid id, ChangeInput input, HttpContext c,
            IDirectoryService d, CancellationToken t) =>
            c.Reply(await d.BlockAsync(c.Caller(), new(id), input.Blocked ??
                throw new Rejection("invalid_request"), c.Expected(), t), c.Expected() + 1));
        api.MapGet("/portfolio", async (HttpContext c, IDirectoryService d, CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            var items = await d.PortfolioAsync(c.Caller(), offset, limit, t);
            return items.Select(p => new
            {
                p.Id,
                p.Slug,
                p.Name,
                p.Archived,
                CanReviewQuality = p.Role is "admin" or "editor"
            });
        });
        api.MapGet("/projects", async (HttpContext c, IDirectoryService d, CancellationToken t) =>
        {
            var (offset, limit) = c.Window();
            var slug = c.Request.Query.TryGetValue("slug", out var value)
                ? new ProjectSlug(value.ToString()) : null;
            return await d.ListAsync(c.Caller(), t, offset, limit, slug: slug);
        });
        api.MapPost("/projects", async (ProjectInput input, HttpContext c, IDirectoryService d,
            CancellationToken t) =>
        {
            var p = await d.CreateAsync(c.Caller(), input.Slug, input.Name, input.Admin, t);
            return c.Reply(p, p.Revision, $"/api/v1/projects/{p.Id}");
        }).Produces<Project>(StatusCodes.Status201Created);
        var g = api.MapGroup("/projects/{projectId:guid}");
        g.MapGet("", async (Guid projectId, HttpContext c, IDirectoryService d, CancellationToken t) =>
        {
            var p = (await d.ListAsync(c.Caller(), t, project: new(projectId))).SingleOrDefault() ??
                throw new Rejection("not_found");
            return c.Reply(p, p.Revision);
        });
        g.MapGet("/settings", async (Guid projectId, HttpContext c, IDirectoryService d,
            CancellationToken t) =>
        {
            var result = await d.SettingsAsync(c.Caller(), new(projectId), null, 0, t);
            return c.Reply(result, result.Revision);
        }).Produces<ProjectSettings>();
        g.MapPut("/settings", async (Guid projectId, ProjectPreferences input, HttpContext c,
            IDirectoryService d, CancellationToken t) =>
        {
            var result = await d.SettingsAsync(c.Caller(), new(projectId), input, c.Expected(), t);
            return c.Reply(result, result.Revision);
        }).Produces<ProjectSettings>();
        g.MapGet("/users", async (Guid projectId, HttpContext c, IDirectoryService d, CancellationToken t) =>
        {
            UserId? lookup = c.Request.Query.TryGetValue("id", out var value)
                ? new UserId(Guid.Parse(value.ToString())) : null;
            var users = await d.UsersAsync(c.Caller(), new(projectId), t, lookup);
            return c.Page(users.Select(u => new { u.Id, u.Name }));
        });
        g.MapGet("/members", async (Guid projectId, HttpContext c, IDirectoryService d,
            CancellationToken t) =>
        {
            var p = await d.MembersAsync(c.Caller(), new(projectId), t);
            return c.Reply(c.Page(p.Members), p.Revision);
        });
        g.MapGet("/audit", async (Guid projectId, HttpContext c, IDirectoryService d, CancellationToken t) =>
        {
            var (cursor, limit) = c.Window();
            DateOnly? Day(string key)
            {
                return c.Request.Query.TryGetValue(key, out var value)
                    ? DateOnly.ParseExact(value.ToString(), "yyyy-MM-dd") : null;
            }
            return await d.AuditAsync(c.Caller(), new(projectId), t, cursor, limit,
                c.Request.Query["search"].ToString(), Day("from"), Day("to"));
        });
        g.MapPatch("", async (Guid projectId, ChangeInput input, HttpContext c, IDirectoryService d,
            CancellationToken t) =>
            c.Reply(await d.ChangeAsync(c.Caller(), new(projectId), null, null, input.Name, null,
                c.Expected(), t), c.Expected() + 1));
        foreach (var archived in new[] { true, false })
            g.MapPost(archived ? "/archive" : "/restore", async (Guid projectId, HttpContext c,
                IDirectoryService d, CancellationToken t) =>
                c.Reply(await d.ChangeAsync(c.Caller(), new(projectId), null, null, null, archived,
                    c.Expected(), t), c.Expected() + 1));
        g.MapPost("/administrators/{outgoing:guid}/transfer/{replacement:guid}",
            async (Guid projectId, Guid outgoing, Guid replacement, HttpContext c, IDirectoryService d,
                CancellationToken t) =>
            {
                var revision = await d.HandoverAsync(c.Caller(), new(projectId), new(outgoing),
                    new(replacement), c.Expected(), t);
                return c.Reply(new
                {
                    revision
                }, revision);
            });
        var approvals = g.MapGroup("/public-approvals");
        approvals.MapGet("", async (Guid projectId, HttpContext c, IDirectoryService d,
            CancellationToken t) =>
        {
            var current = await d.SharingAsync(c.Caller(), new(projectId), null, 0, false, t);
            return c.Reply(current, current.Revision);
        }).Produces<PublicReview>();
        approvals.MapGet("/{id:guid}/metrics", async (Guid projectId, Guid id, long publication,
            HttpContext c, IMetrics metrics, CancellationToken token) =>
        {
            var (offset, limit) = c.Window();
            var visible = await metrics.VisitorPreviewAsync(c.Caller(), new(projectId), new(id),
                publication, offset, limit, token);
            return visible.Select(metric => MetricRoutes.Published(metric, true));
        });
        approvals.MapGet("/{id:guid}/widgets/{widget:guid}/choices/{field:guid}",
            async (Guid projectId, Guid id, Guid widget, Guid field, long publication, HttpContext c,
                IBoards boards, CancellationToken t) =>
            {
                var choices = await boards.VisitorChoicesAsync(c.Caller(), new(projectId), new(id),
                    new(widget), new(field), publication,
                    MetricRoutes.Query(c.Request, "publication"), t);
                return new VisitorFilterPreview(choices.Name, choices.Values);
            });
        approvals.MapPost("/preview", async (Guid projectId, HttpContext c, PublicSelection input,
            IDirectoryService d, CancellationToken t) =>
        {
            var review = await d.SharingAsync(c.Caller(), new(projectId), input, c.Expected(), false, t);
            return c.Reply(review, review.Revision);
        }).Produces<PublicReview>();
        approvals.MapPut("", async (Guid projectId, HttpContext c, PublicSelection input,
            IDirectoryService d, CancellationToken t) =>
        {
            var changed = await d.SharingAsync(c.Caller(), new(projectId), input, c.Expected(), true, t);
            return c.Reply(changed, changed.Revision);
        }).Produces<PublicReview>();
        g.MapPut("/anonymous-viewer", async (Guid projectId, ViewerAccessInput input, HttpContext c,
            IDirectoryService d, CancellationToken t) =>
        {
            var updated = await d.SetAnonymousViewerAsync(c.Caller(), new(projectId), input.Enabled,
                c.Expected(), t);
            return c.Reply(new
            {
                updated.AnonymousViewer,
                updated.PublicAddress,
                updated.Revision
            }, updated.Revision);
        });
        g.MapPut("/members/{id:guid}", async (Guid projectId, Guid id, ChangeInput input, HttpContext c,
            IDirectoryService d, CancellationToken t) =>
            c.Reply(await d.ChangeAsync(c.Caller(), new(projectId), new(id), input.Role ??
                throw new Rejection("invalid_request"), null, null, c.Expected(), t), c.Expected() + 1));
        g.MapDelete("/members/{id:guid}", async (Guid projectId, Guid id, HttpContext c, IDirectoryService d,
            CancellationToken t) =>
            c.Reply(await d.ChangeAsync(c.Caller(), new(projectId), new(id), null, null, null, c.Expected(),
                t), c.Expected() + 1));
    }
}

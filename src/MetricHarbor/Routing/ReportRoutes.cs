using System.Globalization;
using System.Text.Json;

using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

using Microsoft.AspNetCore.Http.Features;

namespace MetricHarbor;

/// <summary>
/// Exposes authenticated project review operations without accepting caller-supplied readings.
/// </summary>
internal static class ReportRoutes
{
    /// <summary>
    /// Maps page reports under the private project API.
    /// </summary>
    /// <param name="api">
    /// Authenticated API route group.
    /// </param>
    internal static void Map(RouteGroupBuilder api)
    {
        var g = api.MapGroup("/projects/{projectId:guid}/editions");
        g.MapPost("/{id:guid}", async (Guid projectId, Guid id, Guid dashboard, Guid page, long publication,
            Guid? previous, HttpContext c, IReports reports, CancellationToken token) =>
        {
            // Selection belongs to the URL. Existing browser clients also send an empty JSON object.
            if (c.Features.Get<IHttpRequestBodyDetectionFeature>()?.CanHaveBody == true)
            {
                using var body = await JsonDocument.ParseAsync(c.Request.Body, cancellationToken: token);
                if (body.RootElement.ValueKind != JsonValueKind.Object ||
                    body.RootElement.EnumerateObject().Any())
                    throw new Rejection("invalid_request");
            }
            if (c.Request.Query["interval"].Count > 1 || c.Request.Query["groupBy"].Count > 1)
                throw new Rejection("invalid_period");
            var (edition, created) = await reports.DraftAsync(c.Caller(), new(projectId), new(id),
                new(dashboard), new(page), publication,
                MetricRoutes.Query(c.Request, "dashboard", "page", "publication", "previous",
                    "interval", "groupBy"),
                previous is Guid original ? new(original) : null, token);
            return c.Reply(edition, edition.Revision, created ? c.Request.Path.Value : null);
        }).Produces<ReportEdition>().Produces<ReportEdition>(StatusCodes.Status201Created);
        g.MapPost("/{id:guid}/publish", async (Guid projectId, Guid id, ReportApproval input,
            HttpContext c, IReports reports, CancellationToken token) =>
        {
            var edition = await reports.ApproveAsync(c.Caller(), new(projectId), new(id), c.Expected(),
                input.Reason, token);
            return c.Reply(edition, edition.Revision);
        }).Produces<ReportEdition>();
        g.MapPost("/{id:guid}/withdraw", async (Guid projectId, Guid id, HttpContext c,
            IReports reports, CancellationToken token) =>
        {
            var edition = await reports.WithdrawAsync(c.Caller(), new(projectId), new(id),
                c.Expected(), token);
            return c.Reply(edition, edition.Revision);
        }).Produces<ReportEdition>();
        g.MapGet("/catalog", (Guid projectId, string? q, Guid? dashboard, Guid? page, string? view,
            DateOnly? from, DateOnly? to, string? status, bool? incomplete, bool? correction,
            string? order, HttpContext c, IReports reports, CancellationToken token) =>
        {
            var query = c.Request.Query;
            if (query.Any(pair => pair.Value.Count > 1) ||
                !CanonicalDate(query, nameof(from), from) || !CanonicalDate(query, nameof(to), to))
                throw new Rejection("invalid_request");
            var search = new ReportSearch(q, dashboard is Guid board ? new(board) : null,
                page is Guid source ? new(source) : null, view, from, to, status, incomplete,
                correction, order);
            return reports.CatalogAsync(c.Caller(), new(projectId), search, c.Window(), token);
        });
        g.MapGet("", (Guid projectId, Guid dashboard, Guid page, HttpContext c,
            IReports reports, CancellationToken token) =>
            reports.ListAsync(c.Caller(), new(projectId), new(dashboard), new(page), token));
        g.MapGet("/{id:guid}", async (Guid projectId, Guid id, bool? live, HttpContext c,
            IReports reports, CancellationToken token) =>
        {
            var edition = await reports.ReadAsync(c.Caller(), new(projectId), new(id), live == true, token);
            return c.Reply(edition, edition.Revision);
        }).Produces<ReportEdition>();
    }

    /// <summary>
    /// Requires an unambiguous ISO calendar date when a report filter is present.
    /// </summary>
    /// <param name="query">
    /// Original query parameters.
    /// </param>
    /// <param name="name">
    /// Date parameter to check.
    /// </param>
    /// <param name="date">
    /// Bound calendar day.
    /// </param>
    /// <returns>
    /// True for an omitted filter or an exact calendar date.
    /// </returns>
    internal static bool CanonicalDate(IQueryCollection query, string name, DateOnly? date) =>
        !query.TryGetValue(name, out var raw) ||
        date.HasValue && raw.ToString() == date.Value.ToString("O", CultureInfo.InvariantCulture);
}

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Read authority for one project in a reporting transaction, without a mutable project or its roster.
/// </summary>
/// <param name="ProjectId">
/// Internal project identity used for storage and publication checks.
/// </param>
/// <param name="Role">
/// Authorized role for this request.
/// </param>
/// <param name="Channel">
/// Audience that determines the format of dashboard links.
/// </param>
/// <param name="PublicAddress">
/// Current sharing address for visitor links.
/// </param>
/// <param name="Allowed">
/// Dataset restrictions imposed by a service grant.
/// </param>
public readonly record struct ReportScope(ProjectId ProjectId, string Role, string Channel,
    ProjectId? PublicAddress, ImmutableArray<DatasetId>? Allowed)
{
    /// <summary>
    /// Checks operation and resource permissions.
    /// </summary>
    /// <param name="roles">
    /// Permitted roles.
    /// </param>
    /// <param name="dataset">
    /// Requested resource.
    /// </param>
    public void Demand(string roles, DatasetId? dataset = null)
    {
        if (dataset != null && Allowed is { } list && !list.Contains(dataset))
            throw new Rejection("not_found");
        if (!roles.Split(' ').Contains(Role))
            throw new Rejection("forbidden");
    }
    /// <summary>
    /// Tests every widget against the current dataset grant.
    /// </summary>
    /// <param name="board">
    /// Candidate published dashboard.
    /// </param>
    /// <param name="catalog">
    /// Published metric versions.
    /// </param>
    /// <returns>
    /// True when this scope covers the whole dashboard.
    /// </returns>
    public bool CanView(Dashboard board, IReadOnlyList<MetricDefinition> catalog) =>
        board.ProjectId == ProjectId && (Allowed is not { } allowed || board.Readings().All(widget =>
            catalog.Any(metric => metric.Id == widget.MetricId && metric.Version == widget.MetricVersion &&
                allowed.Contains(metric.Schema.Id))));

    /// <summary>
    /// Builds a link in the same audience as this read.
    /// </summary>
    /// <param name="board">
    /// Visible dashboard identifier.
    /// </param>
    /// <returns>
    /// Address in the visitor or authenticated workspace.
    /// </returns>
    public string LinkTo(DashboardId board) => Channel == "public"
        ? $"/?view=public#{PublicAddress}/overview/{board}"
        : $"/#{ProjectId}/overview/{board}";
}

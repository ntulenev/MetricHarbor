namespace MetricHarbor.Models;

/// <summary>
/// Current authority inside a locked project.
/// </summary>
/// <param name="Project">
/// Project snapshot.
/// </param>
/// <param name="Role">
/// Effective role.
/// </param>
/// <param name="Actor">
/// Audit identity.
/// </param>
/// <param name="Channel">
/// Request origin.
/// </param>
/// <param name="Allowed">
/// Optional dataset restriction.
/// </param>
public sealed record Scope(Project Project, string Role, string Actor, string Channel,
    System.Collections.Immutable.ImmutableArray<DatasetId>? Allowed = null)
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
        board.ProjectId == Project.Id && (Allowed == null || board.Widgets.All(widget =>
            catalog.Any(metric => metric.Id == widget.MetricId && metric.Version == widget.MetricVersion &&
                Allowed.Value.Contains(metric.Schema.Id))));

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
        ? $"/?view=public#{Project.PublicAddress}/overview/{board}"
        : $"/#{Project.Id}/overview/{board}";
}

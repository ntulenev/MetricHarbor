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
    /// Projects existing access decisions onto the read-only dashboard and metric contract.
    /// </summary>
    /// <returns>
    /// Reporting authority with the same audience and dataset grant.
    /// </returns>
    public ReportScope ForReports() => new(Project.Id, Role, Channel, Project.PublicAddress, Allowed);

    /// <summary>
    /// Checks operation and resource permissions.
    /// </summary>
    /// <param name="roles">
    /// Permitted roles.
    /// </param>
    /// <param name="dataset">
    /// Requested resource.
    /// </param>
    public void Demand(string roles, DatasetId? dataset = null) => ForReports().Demand(roles, dataset);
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
        ForReports().CanView(board, catalog);

    /// <summary>
    /// Builds a link in the same audience as this read.
    /// </summary>
    /// <param name="board">
    /// Visible dashboard identifier.
    /// </param>
    /// <returns>
    /// Address in the visitor or authenticated workspace.
    /// </returns>
    public string LinkTo(DashboardId board) => ForReports().LinkTo(board);
}

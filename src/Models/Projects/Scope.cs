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
public sealed record Scope(Project Project, string Role, string Actor, string Channel, System.Collections.Immutable.ImmutableArray<DatasetId>? Allowed = null)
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
}

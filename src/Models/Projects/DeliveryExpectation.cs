namespace MetricHarbor.Models;

/// <summary>
/// Identifies the member responsible for timely imports.
/// </summary>
/// <param name="Dataset">
/// Dataset in this project.
/// </param>
/// <param name="Owner">
/// Responsible project member.
/// </param>
/// <param name="Hours">
/// Maximum interval or zero to disable checking.
/// </param>
public sealed record DeliveryExpectation(DatasetId Dataset, UserId? Owner, int Hours) : WorkspaceInput
{
    /// <summary>
    /// Settings the operator reviewed before submitting this change.
    /// </summary>
    public DeliveryExpectationSnapshot? Expected
    {
        get; init;
    }

    /// <summary>
    /// Prevents another operator's assignment or timer change from being overwritten.
    /// </summary>
    /// <param name="current">
    /// Current settings under the project write lock.
    /// </param>
    public void DemandCurrent(DeliveryExpectationSnapshot current)
    {
        if (Expected == null && current.Owner != null)
            throw new Rejection("missing_revision");
        if (Expected != null && Expected != current)
            throw new Rejection("stale_revision");
    }

    /// <summary>
    /// Requires an active project editor or administrator while monitoring is enabled.
    /// </summary>
    /// <param name="role">
    /// Current membership in this project, or null when absent.
    /// </param>
    /// <param name="blocked">
    /// Whether portal access has been suspended.
    /// </param>
    public void DemandOwner(string? role, bool blocked)
    {
        if (Hours > 0 && (Owner == null || blocked || role is not ("admin" or "editor")))
            throw new Rejection("invalid_request");
    }
}

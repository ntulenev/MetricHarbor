namespace MetricHarbor.Models;

/// <summary>
/// Facts common to receipts and operational reports, with a projection specific to each operation.
/// </summary>
public interface IWorkspaceResult
{
    /// <summary>
    /// Identity returned for a queued job or a changed resource.
    /// </summary>
    WorkspaceId? Identity
    {
        get;
    }

    /// <summary>
    /// Number of changed records for operations that report a count.
    /// </summary>
    int? Affected
    {
        get;
    }
}

namespace MetricHarbor.Models;

/// <summary>
/// Time between automatic backups.
/// </summary>
/// <param name="Days">
/// Days between backups or zero to disable scheduling.
/// </param>
public sealed record BackupSchedule(int Days) : WorkspaceInput
{
    /// <summary>
    /// Leaves time for retries and verification during the thirty-day recovery window.
    /// </summary>
    public void Validate()
    {
        const int MAX_INTERVAL_DAYS = 7;
        if (Days is < 0 or > MAX_INTERVAL_DAYS)
            throw new Rejection("invalid_request");
    }
}

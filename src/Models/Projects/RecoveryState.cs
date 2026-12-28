namespace MetricHarbor.Models;

/// <summary>
/// Locked package or worker state for a recovery command.
/// </summary>
/// <param name="Operation">
/// Kind of package or worker request.
/// </param>
/// <param name="Stage">
/// Last durably recorded checkpoint.
/// </param>
/// <param name="Owned">
/// Whether the caller owns this job.
/// </param>
/// <param name="Current">
/// Whether the package retention period has not elapsed.
/// </param>
/// <param name="Verified">
/// True only if the most recent verification succeeded.
/// </param>
/// <param name="Authorized">
/// Whether this operator can use the underlying package.
/// </param>
public sealed record RecoveryState(string Operation, string Stage, bool Owned, bool Current,
    bool Verified, bool Authorized)
{
    /// <summary>
    /// Checks the command before the atomic database guards for leases and last usable copies.
    /// </summary>
    /// <param name="action">
    /// Requested worker or package transition.
    /// </param>
    public void Demand(string action)
    {
        if (action is "cancel" or "retry")
        {
            if (!Owned || Operation is not ("backup" or "configuration" or "recover" or "verify" or "expire"))
                throw new Rejection("not_found");
            if (action == "cancel" && Stage is not ("queued" or "working") ||
                action == "retry" && Stage is not ("failed" or "cancelled"))
                throw new Rejection("stale_revision");
            if (action == "retry" && !Authorized)
                throw new Rejection("forbidden");
            return;
        }
        if (action is not ("recover" or "verify" or "expire") ||
            Operation is not ("backup" or "configuration") || Stage != "complete" ||
            !Current && action != "expire")
            throw new Rejection("not_found");
        if (Operation == "backup" && !Authorized)
            throw new Rejection("forbidden");
        if (action == "recover" && !Verified)
            throw new Rejection("invalid_request");
    }
}

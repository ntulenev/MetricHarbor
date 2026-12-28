namespace MetricHarbor.Models;

/// <summary>
/// Enforces file delivery and migration transitions at a locked checkpoint.
/// </summary>
/// <param name="Stage">
/// Last committed checkpoint.
/// </param>
/// <param name="Migration">
/// Whether a source is being replaced.
/// </param>
/// <param name="Owned">
/// True when this actor owns the operation.
/// </param>
/// <param name="Matches">
/// Whether a comparison proved full equivalence.
/// </param>
/// <param name="RecoveryReady">
/// A verified, unexpired backup belongs to this project and migration.
/// </param>
/// <param name="ConsumersCurrent">
/// The reviewed migration still has the same dependent metrics, grants and dashboards.
/// </param>
public sealed record DeliveryState(string Stage, bool Migration, bool Owned, bool Matches,
    bool RecoveryReady, bool ConsumersCurrent = true)
{
    /// <summary>
    /// Refuses invalid commands before storing any new rows or receipts.
    /// </summary>
    /// <param name="action">
    /// Authorized operation on this checkpoint.
    /// </param>
    public void Demand(string action)
    {
        if (!Owned && action != "takeover")
            throw new Rejection("not_found");
        var allowed = action switch
        {
            "stage" or "pause-upload" => Stage == "staging",
            "resume-upload" => Stage == "paused",
            "cancel-upload" => Stage is "staging" or "paused" or "ready",
            "apply-file" => Stage == "ready",
            "compare" or "abandon" => Migration && Stage is "staged" or "compared",
            "cutover" => Migration && Stage == "compared",
            "rollback" => Migration && Stage == "live",
            "takeover" => !Owned && Migration &&
                Stage is "staging" or "paused" or "ready" or "staged" or "compared" or "live",
            _ => false
        };
        if (!allowed)
            throw new Rejection("stale_revision");
        if (Migration && !ConsumersCurrent && action is "apply-file" or "compare" or "cutover" or "rollback")
            throw new Rejection("stale_revision");
        if (action == "cutover" && !Matches || action is "cutover" or "rollback" && !RecoveryReady)
            throw new Rejection("dependency");
    }
}

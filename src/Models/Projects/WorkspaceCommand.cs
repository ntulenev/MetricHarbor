namespace MetricHarbor.Models;

/// <summary>
/// An operation with its retry identity and validated input.
/// </summary>
/// <param name="Action">
/// Operation recognized by the project policy.
/// </param>
/// <param name="Request">
/// Retry key for a command or null for a panel.
/// </param>
/// <param name="Input">
/// Parameters specific to this operation.
/// </param>
public sealed record WorkspaceCommand(string Action, WorkspaceId? Request, WorkspaceInput? Input)
{
    /// <summary>
    /// Validates delivery manifests, schedule bounds and bulk grant selections.
    /// </summary>
    public void Validate()
    {
        const int MAX_DAYS = 365;
        const int MAX_HOURS = MAX_DAYS * 24;
        const int MAX_GRANTS = 100;
        const int MAX_REASON_LENGTH = 240;
        if (Action is "cutover" or "rollback" && (Input is not JobTransition change ||
            string.IsNullOrWhiteSpace(change.Reason) || change.Reason.Trim().Length > MAX_REASON_LENGTH))
            throw new Rejection("dependency");
        if (Input is DeliveryPlan plan)
            plan.Validate();
        if (Input is BackupSchedule schedule)
            schedule.Validate();
        if (Input is DeliveryExpectation { Hours: < 0 or > MAX_HOURS } ||
            Input is GrantSelection selection &&
            (selection.Grants.IsDefaultOrEmpty || selection.Grants.Length > MAX_GRANTS))
            throw new Rejection("invalid_request");
    }

    /// <summary>
    /// Indicates whether the project lock must exclude concurrent writers.
    /// </summary>
    public bool Writes => Request != null && Action is not ("inspect" or "history" or "find-rows");
}

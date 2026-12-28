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
    /// Indicates whether the project lock must exclude concurrent writers.
    /// </summary>
    public bool Writes => Request != null && Action is not ("inspect" or "history" or "find-rows");
}

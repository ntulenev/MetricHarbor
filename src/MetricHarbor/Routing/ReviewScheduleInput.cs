namespace MetricHarbor;

/// <summary>
/// Schedule command with both source preconditions required for enabling automatic drafts.
/// </summary>
/// <param name="Frequency">
/// Weekly or monthly calendar.
/// </param>
/// <param name="Enabled">
/// Approve the reviewed source or pause the current schedule.
/// </param>
/// <param name="ViewRevision">
/// Revision of the team view presented to the administrator.
/// </param>
/// <param name="Publication">
/// Dashboard publication reviewed with that selection.
/// </param>
internal sealed record ReviewScheduleInput(string Frequency, bool Enabled, long? ViewRevision,
    long? Publication);

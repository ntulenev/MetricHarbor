namespace MetricHarbor.Models;

/// <summary>
/// One finding for one rule version and local period, retained across retries and repairs.
/// </summary>
/// <param name="Id">
/// Persistent issue identity.
/// </param>
/// <param name="Dataset">
/// Affected dataset.
/// </param>
/// <param name="RuleRevision">
/// Version active when the issue opened.
/// </param>
/// <param name="Rule">
/// Requirements at detection.
/// </param>
/// <param name="Evidence">
/// Latest check for this period.
/// </param>
/// <param name="State">
/// Open, acknowledged, resolved or retired.
/// </param>
/// <param name="Assignee">
/// Responsible project member.
/// </param>
/// <param name="Revision">
/// Version guarding concurrent changes.
/// </param>
/// <param name="Opened">
/// First detected in UTC.
/// </param>
/// <param name="Updated">
/// Last transition in UTC.
/// </param>
public sealed record QualityIssue(QualityIssueId Id, DatasetId Dataset, long RuleRevision,
    DeliveryRule Rule, DeliveryAssessment Evidence, string State, UserId? Assignee, long Revision,
    DateTime Opened, DateTime Updated)
{
    /// <summary>
    /// Reconciles one period while preserving triage across repeated failures.
    /// </summary>
    /// <param name="schedule">
    /// Rule being evaluated.
    /// </param>
    /// <param name="evidence">
    /// Coverage for a single window.
    /// </param>
    /// <param name="prior">
    /// Existing issue for this version and window.
    /// </param>
    /// <param name="now">
    /// Current UTC instant.
    /// </param>
    /// <returns>
    /// The next issue or no finding for a healthy period.
    /// </returns>
    public static QualityIssue? Reconcile(DeliverySchedule schedule, DeliveryAssessment evidence,
        QualityIssue? prior, DateTime now)
    {
        if (prior != null && (prior.Dataset != schedule.Dataset || prior.RuleRevision != schedule.Revision ||
            prior.Evidence.Window.Start != evidence.Window.Start || prior.State == "retired"))
            throw new Rejection("stale_revision");
        if (evidence.Status == "pending")
            return prior;
        var complete = evidence.Status == "complete";
        if (prior == null)
            return complete ? null : new(new(Guid.NewGuid()), schedule.Dataset, schedule.Revision,
                schedule.Rule, evidence, "open", null, 1, now, now);
        var previous = prior.Evidence;
        if (complete && prior.State == "resolved" ||
            previous.Status == evidence.Status && previous.Rows == evidence.Rows &&
            previous.Missing.SequenceEqual(evidence.Missing))
            return prior;
        return prior with
        {
            State = complete ? "resolved" : prior.State == "resolved" ? "open" : prior.State,
            Evidence = evidence,
            Revision = prior.Revision + 1,
            Updated = now
        };
    }

    /// <summary>
    /// Rejects new work on a finding that has already recovered or whose rule has been replaced.
    /// </summary>
    public void RequireActive()
    {
        if (State is not ("open" or "acknowledged"))
            throw new Rejection("stale_revision");
    }

    /// <summary>
    /// Applies one authorized action to a current finding.
    /// </summary>
    /// <param name="input">
    /// Requested assignment, acknowledgement or private note.
    /// </param>
    /// <param name="expected">
    /// Version reviewed by the editor.
    /// </param>
    /// <param name="now">
    /// UTC time of the operation.
    /// </param>
    /// <returns>
    /// The changed finding.
    /// </returns>
    public QualityIssue Change(IssueChange input, long expected, DateTime now)
    {
        Models.Revision.Check(expected, Revision);
        RequireActive();
        var next = this with
        {
            Revision = Revision + 1,
            Updated = now
        };
        return input switch
        {
            { Action: "acknowledge", Assignee: null, Comment: null } when State == "open" =>
                next with
                {
                    State = "acknowledged"
                },
            { Action: "assign", Comment: null } when input.Assignee != Assignee =>
                next with
                {
                    Assignee = input.Assignee
                },
            { Action: "comment", Assignee: null, Comment: { } note }
                when !string.IsNullOrWhiteSpace(note) && note.Length <= MAX_NOTE && !note.Contains('\0') =>
                next,
            _ => throw new Rejection("invalid_request")
        };
    }

    /// <summary>
    /// Closes an outstanding issue when its rule is replaced.
    /// </summary>
    /// <param name="now">
    /// Time of replacement.
    /// </param>
    /// <returns>
    /// A historical record distinct from a successful recovery.
    /// </returns>
    public QualityIssue Retire(DateTime now) =>
        this with
        {
            State = "retired",
            Revision = Revision + 1,
            Updated = now
        };

    private const int MAX_NOTE = 1000;
}

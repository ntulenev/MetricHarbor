namespace MetricHarbor.Models;

/// <summary>
/// A private editorial decision kept separately from the captured reading and any later correction.
/// </summary>
/// <param name="Id">
/// Stable decision identity.
/// </param>
/// <param name="Project">
/// Owning workspace.
/// </param>
/// <param name="Source">
/// Exact edition, widget and captured row.
/// </param>
/// <param name="Note">
/// Decision recorded by the reviewer.
/// </param>
/// <param name="Issue">
/// Linked delivery issue in the same project, if any.
/// </param>
/// <param name="Actor">
/// Member responsible for this revision.
/// </param>
/// <param name="Updated">
/// UTC time of this revision.
/// </param>
/// <param name="Owner">
/// Current assignee, retained after departure for attribution.
/// </param>
/// <param name="Due">
/// Calendar deadline for assigned work.
/// </param>
/// <param name="Closed">
/// Whether the decision is resolved.
/// </param>
/// <param name="Revision">
/// Optimistic concurrency token.
/// </param>
/// <param name="Action">
/// Transition that produced this revision.
/// </param>
public sealed record ReportDecision(DecisionId Id, ProjectId Project, ReportAnchor Source, string Note,
    QualityIssueId? Issue, UserId Actor, DateTime Updated, UserId? Owner = null,
    DateOnly? Due = null, bool Closed = false, long Revision = 1, string Action = "record")
{
    /// <summary>
    /// Records a decision after verifying the published source without changing the report.
    /// </summary>
    /// <param name="id">
    /// Independent identity for the decision.
    /// </param>
    /// <param name="project">
    /// Authorized workspace.
    /// </param>
    /// <param name="source">
    /// Selected point in the saved series.
    /// </param>
    /// <param name="edition">
    /// Retained edition from this project.
    /// </param>
    /// <param name="note">
    /// Private review text.
    /// </param>
    /// <param name="issue">
    /// Optional operational issue verified within the project.
    /// </param>
    /// <param name="actor">
    /// Editor recording the decision.
    /// </param>
    /// <param name="now">
    /// UTC time of the operation.
    /// </param>
    /// <returns>
    /// The first revision of the decision.
    /// </returns>
    public static ReportDecision Record(DecisionId id, ProjectId project, ReportAnchor source,
        ReportEdition edition, string? note, QualityIssueId? issue, UserId actor, DateTime now)
    {
        source.RequireReading(edition, now);
        if (string.IsNullOrWhiteSpace(note) || note.Length > MAX_NOTE || note.Contains('\0'))
            throw new Rejection("invalid_request");
        return new(id, project, source, note.Trim(), issue, actor, now);
    }

    /// <summary>
    /// Applies a single revision without changing the note, source or prior history.
    /// </summary>
    /// <param name="input">
    /// Requested transition.
    /// </param>
    /// <param name="expected">
    /// Revision the editor reviewed.
    /// </param>
    /// <param name="actor">
    /// Editor performing this transition.
    /// </param>
    /// <param name="now">
    /// Current UTC time.
    /// </param>
    /// <returns>
    /// New immutable revision.
    /// </returns>
    public ReportDecision Change(DecisionChange input, long expected, UserId actor, DateTime now)
    {
        Models.Revision.Check(expected, Revision);
        var next = this with
        {
            Revision = Revision + 1,
            Actor = actor,
            Updated = now,
            Action = input.Action
        };
        if (input is { Action: "assign", Owner: not null, Due: not null } && !Closed &&
            (input.Owner != Owner || input.Due != Due))
            return next with
            {
                Owner = input.Owner,
                Due = input.Due
            };
        if (input.Owner != null || input.Due != null)
            throw new Rejection("invalid_request");
        return input.Action switch
        {
            "release" when !Closed && Owner != null => next with
            {
                Owner = null,
                Due = null
            },
            "close" when !Closed => next with
            {
                Closed = true
            },
            "reopen" when Closed => next with
            {
                Closed = false
            },
            _ => throw new Rejection("invalid_request")
        };
    }

    private const int MAX_NOTE = 1000;
}

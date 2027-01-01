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
public sealed record ReportDecision(DecisionId Id, ProjectId Project, ReportAnchor Source, string Note,
    QualityIssueId? Issue, UserId Actor, DateTime Updated)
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

    private const int MAX_NOTE = 1000;
}

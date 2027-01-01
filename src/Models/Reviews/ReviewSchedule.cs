namespace MetricHarbor.Models;

/// <summary>
/// One recurring draft per team view, pinned to an approved selection revision.
/// </summary>
/// <param name="View">
/// Team view identity.
/// </param>
/// <param name="Name">
/// Display name at approval.
/// </param>
/// <param name="ViewRevision">
/// Approved selection revision.
/// </param>
/// <param name="Cadence">
/// Reporting frequency and activation.
/// </param>
/// <param name="Zone">
/// Project reporting zone at approval.
/// </param>
/// <param name="Next">
/// Next exclusive reporting cutoff.
/// </param>
/// <param name="Revision">
/// Write precondition.
/// </param>
/// <param name="Status">
/// Last outcome without sensitive exception details.
/// </param>
/// <param name="Attempts">
/// Consecutive failures for this run.
/// </param>
/// <param name="LastPeriod">
/// Last successful exclusive cutoff.
/// </param>
/// <param name="Draft">
/// Most recent prepared edition.
/// </param>
/// <param name="Skipped">
/// Number of missed periods before this draft.
/// </param>
/// <param name="RetiredAt">
/// UTC removal time of a deleted team view for the bounded history list.
/// </param>
public sealed record ReviewSchedule(ViewId View, string Name, long ViewRevision, ReviewCadence Cadence,
    string Zone, DateOnly Next, long Revision, string Status, int Attempts, DateOnly? LastPeriod = null,
    EditionId? Draft = null, int Skipped = 0, DateTime? RetiredAt = null)
{
    /// <summary>
    /// Earliest dispatch read with the active schedule, including any worker backoff.
    /// </summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public DateTime? DispatchAt
    {
        get; init;
    }

    /// <summary>
    /// Calculates the boundary after the next run.
    /// </summary>
    public DateOnly Following => Cadence.Shift(Next, true);

    /// <summary>
    /// Pins an administrator's approval to exactly the team selection and publication they reviewed.
    /// </summary>
    /// <param name="selected">
    /// Current selection read under the project lock.
    /// </param>
    /// <param name="viewRevision">
    /// Reviewed team selection revision.
    /// </param>
    /// <param name="publication">
    /// Reviewed dashboard publication.
    /// </param>
    public static void RequireApproval(LiveView selected, long? viewRevision, long? publication)
    {
        if (!selected.Team)
            throw new Rejection("forbidden");
        if (viewRevision == null || publication == null)
            throw new Rejection("missing_revision");
        Models.Revision.Check(viewRevision.Value, selected.Revision);
        Models.Revision.Check(publication.Value, selected.Publication);
    }

    /// <summary>
    /// Separates an immediate enqueue or deferred retry from the calendar cutoff being reported.
    /// </summary>
    /// <param name="now">
    /// UTC instant of the scheduling decision.
    /// </param>
    /// <returns>
    /// UTC eligibility for the next dispatch, or no dispatch for a suspended schedule.
    /// </returns>
    public DateTime? DueAt(DateTime now)
    {
        if (!Cadence.Enabled)
            return null;
        return Status switch
        {
            "scheduled" => now,
            "retrying" => now.AddMinutes(RETRY_MINUTES),
            _ => ReviewCadence.Midnight(Next, TimeZoneInfo.FindSystemTimeZoneById(Zone))
        };
    }

    /// <summary>
    /// Marks a successfully captured draft and skips older missed periods.
    /// </summary>
    /// <param name="end">
    /// Newest complete period boundary.
    /// </param>
    /// <param name="draft">
    /// Identifier of the captured report.
    /// </param>
    /// <returns>
    /// Updated schedule.
    /// </returns>
    public ReviewSchedule Complete(DateOnly end, EditionId draft)
    {
        if (!Cadence.Enabled || end < Next || end != Cadence.Boundary(end))
            throw new Rejection("invalid_period");
        var skipped = 0;
        for (var start = Next; start < end; start = Cadence.Shift(start, true))
            skipped++;
        return this with
        {
            Status = "prepared",
            Draft = draft,
            LastPeriod = end,
            Next = Cadence.Shift(end, true),
            Attempts = 0,
            Skipped = skipped,
            Revision = Revision + 1
        };
    }

    /// <summary>
    /// Requires explicit approval before a removed, changed or paused source can run again.
    /// </summary>
    /// <param name="reason">
    /// Operator-visible cause for this pause.
    /// </param>
    /// <param name="retiredAt">
    /// UTC time of deletion for a retired team view.
    /// </param>
    /// <returns>
    /// A disabled schedule retaining its history.
    /// </returns>
    public ReviewSchedule Pause(string reason = "paused", DateTime? retiredAt = null)
    {
        if (reason is not ("paused" or "view changed" or "view deleted" or "capacity reached" or "review") ||
            (reason == "view deleted") != retiredAt.HasValue || RetiredAt != null)
            throw new Rejection("invalid_request");
        return this with
        {
            Cadence = Cadence with
            {
                Enabled = false
            },
            Revision = Revision + 1,
            Status = reason,
            RetiredAt = retiredAt
        };
    }

    /// <summary>
    /// Suspends invalid schedules and limits retries after temporary errors.
    /// </summary>
    /// <param name="permanent">
    /// Whether the source or author requires review.
    /// </param>
    /// <returns>
    /// Schedule after this attempt.
    /// </returns>
    public ReviewSchedule Fail(bool permanent)
    {
        var attempts = Attempts + 1;
        var pause = permanent || attempts >= MAX_ATTEMPTS;
        return this with
        {
            Status = permanent ? "review" : pause ? "failed" : "retrying",
            Cadence = Cadence with
            {
                Enabled = !pause
            },
            Attempts = attempts,
            Revision = Revision + 1
        };
    }

    private const int RETRY_MINUTES = 5;
    private const int MAX_ATTEMPTS = 3;
}

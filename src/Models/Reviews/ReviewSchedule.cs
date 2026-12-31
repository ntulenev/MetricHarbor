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
public sealed record ReviewSchedule(ViewId View, string Name, long ViewRevision, ReviewCadence Cadence,
    string Zone, DateOnly Next, long Revision, string Status, int Attempts, DateOnly? LastPeriod = null,
    EditionId? Draft = null, int Skipped = 0)
{
    /// <summary>
    /// Calculates the boundary after the next run.
    /// </summary>
    public DateOnly Following => Cadence.Shift(Next, true);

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
    /// <returns>
    /// A disabled schedule retaining its history.
    /// </returns>
    public ReviewSchedule Pause(string reason = "paused")
    {
        if (reason is not ("paused" or "view changed" or "view deleted" or "capacity reached"))
            throw new Rejection("invalid_request");
        return this with
        {
            Cadence = Cadence with
            {
                Enabled = false
            },
            Revision = Revision + 1,
            Status = reason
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

    private const int MAX_ATTEMPTS = 3;
}

namespace MetricHarbor.Models;

/// <summary>
/// Checks optimistic concurrency before a state transition.
/// </summary>
public static class Revision
{
    /// <summary>
    /// Rejects a stale write before changing state.
    /// </summary>
    /// <param name="expected">
    /// Version read by the caller.
    /// </param>
    /// <param name="actual">
    /// Current stored revision.
    /// </param>
    public static void Check(long expected, long actual)
    {
        if (expected != actual)
            throw new Rejection("stale_revision");
    }
}

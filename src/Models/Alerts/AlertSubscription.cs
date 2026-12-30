namespace MetricHarbor.Models;

/// <summary>
/// Project choice for one operator approved destination.
/// </summary>
/// <param name="Enabled">
/// Opt in flag.
/// </param>
/// <param name="CriticalOnly">
/// Limit delivery to critical incidents.
/// </param>
/// <param name="QuietFrom">
/// First quiet hour in UTC.
/// </param>
/// <param name="QuietUntil">
/// First nonquiet hour in UTC.
/// </param>
public sealed record AlertSubscription(bool Enabled, bool CriticalOnly, int QuietFrom, int QuietUntil)
{
    /// <summary>
    /// Checks whole hour boundaries.
    /// </summary>
    public void Validate()
    {
        if (QuietFrom is < 0 or >= HOURS || QuietUntil is < 0 or >= HOURS)
            throw new Rejection("invalid_request");
    }

    /// <summary>
    /// Tests the delivery window including wrap around midnight.
    /// </summary>
    /// <param name="now">
    /// Clock in UTC.
    /// </param>
    /// <returns>
    /// Whether messages can be sent now.
    /// </returns>
    public bool CanSend(DateTime now) => Enabled && (QuietFrom <= QuietUntil
        ? now.Hour < QuietFrom || now.Hour >= QuietUntil
        : now.Hour < QuietFrom && now.Hour >= QuietUntil);

    private const int HOURS = 24;
}

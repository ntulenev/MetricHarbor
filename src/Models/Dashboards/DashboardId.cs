namespace MetricHarbor.Models;

/// <summary>
/// Stable dashboard identity independent of its display label.
/// </summary>
public sealed record DashboardId
{
    /// <summary>
    /// Rejects an invalid dashboard identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate dashboard identifier.
    /// </param>
    public DashboardId(Guid value)
    {
        if (value == Guid.Empty)
            throw new Rejection("invalid_id");
        Value = value;
    }
    /// <summary>
    /// Canonical value for persistence and transport.
    /// </summary>
    public Guid Value
    {
        get;
    }
    /// <inheritdoc/>
    public override string ToString() => Value.ToString("D");
}

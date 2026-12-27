namespace MetricHarbor.Models;

/// <summary>
/// Stable page identity independent of its display label.
/// </summary>
public sealed record PageId
{
    /// <summary>
    /// Rejects an invalid page identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate page identifier.
    /// </param>
    public PageId(Guid value)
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

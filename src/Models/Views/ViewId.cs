namespace MetricHarbor.Models;

/// <summary>
/// Stable saved view identity independent of its display label.
/// </summary>
public sealed record ViewId
{
    /// <summary>
    /// Rejects an invalid saved view identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate saved view identifier.
    /// </param>
    public ViewId(Guid value)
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

namespace MetricHarbor.Models;

/// <summary>
/// Stable user identity independent of its display label.
/// </summary>
public sealed record UserId
{
    /// <summary>
    /// Rejects an invalid user identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate user identifier.
    /// </param>
    public UserId(Guid value)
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

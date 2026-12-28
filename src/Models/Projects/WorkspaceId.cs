namespace MetricHarbor.Models;

/// <summary>
/// Stable workspace operation identity independent of its display label.
/// </summary>
public sealed record WorkspaceId
{
    /// <summary>
    /// Rejects an invalid workspace operation identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate workspace operation identifier.
    /// </param>
    public WorkspaceId(Guid value)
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

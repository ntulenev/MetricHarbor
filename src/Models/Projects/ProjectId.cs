namespace MetricHarbor.Models;

/// <summary>
/// Stable project identity independent of its display label.
/// </summary>
public sealed record ProjectId
{
    /// <summary>
    /// Rejects an invalid project identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate project identifier.
    /// </param>
    public ProjectId(Guid value)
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

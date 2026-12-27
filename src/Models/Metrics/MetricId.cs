namespace MetricHarbor.Models;

/// <summary>
/// Stable metric identity independent of its display label.
/// </summary>
public sealed record MetricId
{
    /// <summary>
    /// Rejects an invalid metric identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate metric identifier.
    /// </param>
    public MetricId(Guid value)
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

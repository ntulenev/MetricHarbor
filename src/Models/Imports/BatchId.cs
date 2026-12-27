namespace MetricHarbor.Models;

/// <summary>
/// Stable batch identity independent of its display label.
/// </summary>
public sealed record BatchId
{
    /// <summary>
    /// Rejects an invalid batch identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate batch identifier.
    /// </param>
    public BatchId(Guid value)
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

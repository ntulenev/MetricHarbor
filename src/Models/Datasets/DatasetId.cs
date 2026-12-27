namespace MetricHarbor.Models;

/// <summary>
/// Stable dataset identity independent of its display label.
/// </summary>
public sealed record DatasetId
{
    /// <summary>
    /// Rejects an invalid dataset identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate dataset identifier.
    /// </param>
    public DatasetId(Guid value)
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

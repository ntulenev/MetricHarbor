namespace MetricHarbor.Models;

/// <summary>
/// Stable identity for a delivery finding.
/// </summary>
public sealed record QualityIssueId
{
    /// <summary>
    /// Rejects an missing issue identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate project identifier.
    /// </param>
    public QualityIssueId(Guid value)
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

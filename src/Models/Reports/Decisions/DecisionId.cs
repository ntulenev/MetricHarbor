namespace MetricHarbor.Models;

/// <summary>
/// Identifies one decision across its assignment and resolution history.
/// </summary>
public sealed record DecisionId
{
    /// <summary>
    /// Rejects an invalid report decision identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate report decision identifier.
    /// </param>
    public DecisionId(Guid value)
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

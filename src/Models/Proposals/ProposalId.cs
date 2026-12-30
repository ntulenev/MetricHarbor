namespace MetricHarbor.Models;

/// <summary>
/// Stable proposal identity independent of its display label.
/// </summary>
public sealed record ProposalId
{
    /// <summary>
    /// Rejects an invalid proposal identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate proposal identifier.
    /// </param>
    public ProposalId(Guid value)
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

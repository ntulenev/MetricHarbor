namespace MetricHarbor.Models;

/// <summary>
/// Stable integration identity independent of its display label.
/// </summary>
public sealed record IntegrationId
{
    /// <summary>
    /// Rejects an invalid integration identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate integration identifier.
    /// </param>
    public IntegrationId(Guid value)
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

namespace MetricHarbor.Models;

/// <summary>
/// Stable report edition identity independent of its display label.
/// </summary>
public sealed record EditionId
{
    /// <summary>
    /// Rejects an invalid report edition identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate report edition identifier.
    /// </param>
    public EditionId(Guid value)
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

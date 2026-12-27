namespace MetricHarbor.Models;

/// <summary>
/// Stable section identity independent of its display label.
/// </summary>
public sealed record SectionId
{
    /// <summary>
    /// Rejects an invalid section identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate section identifier.
    /// </param>
    public SectionId(Guid value)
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

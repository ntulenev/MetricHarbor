namespace MetricHarbor.Models;

/// <summary>
/// Stable field identity independent of its display label.
/// </summary>
public sealed record FieldId
{
    /// <summary>
    /// Rejects an invalid field identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate field identifier.
    /// </param>
    public FieldId(Guid value)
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

namespace MetricHarbor.Models;

/// <summary>
/// Stable row identity independent of its display label.
/// </summary>
public sealed record RowId
{
    /// <summary>
    /// Rejects an invalid row identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate row identifier.
    /// </param>
    public RowId(Guid value)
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

namespace MetricHarbor.Models;

/// <summary>
/// Stable widget identity independent of its display label.
/// </summary>
public sealed record WidgetId
{
    /// <summary>
    /// Rejects an invalid widget identifier.
    /// </summary>
    /// <param name="value">
    /// Candidate widget identifier.
    /// </param>
    public WidgetId(Guid value)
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

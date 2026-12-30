namespace MetricHarbor.Models;

/// <summary>
/// Identifies a saved template independently of its source and destination projects.
/// </summary>
public sealed record TemplateId
{
    /// <summary>
    /// Rejects an empty template identity.
    /// </summary>
    /// <param name="value">
    /// Identifier assigned when exporting the publication.
    /// </param>
    public TemplateId(Guid value)
    {
        if (value == Guid.Empty)
            throw new Rejection("invalid_id");
        Value = value;
    }

    /// <summary>
    /// Identifier persisted with an imported dashboard.
    /// </summary>
    public Guid Value
    {
        get;
    }

    /// <inheritdoc/>
    public override string ToString() => Value.ToString("D");
}

namespace MetricHarbor.Models;

/// <summary>
/// Describes an expected domain refusal without recording sensitive input.
/// </summary>
public sealed class Rejection : Exception
{
    /// <summary>
    /// Identifies the rejected operation and optional cell.
    /// </summary>
    /// <param name="code">
    /// Stable reason.
    /// </param>
    /// <param name="row">
    /// One-based row.
    /// </param>
    /// <param name="field">
    /// Schema field.
    /// </param>
    public Rejection(string code, int? row = null, string? field = null) : base(code)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        Code = code;
        Row = row;
        Field = field;
    }
    /// <summary>
    /// Stable contract identifier independent of exception formatting.
    /// </summary>
    public string Code
    {
        get;
    }
    /// <summary>
    /// One-based input position for an import error.
    /// </summary>
    public int? Row
    {
        get;
    }
    /// <summary>
    /// Name of the offending column.
    /// </summary>
    public string? Field
    {
        get;
    }
}

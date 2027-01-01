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
        if (!_knownCodes.Contains(code))
            throw new ArgumentOutOfRangeException(nameof(code), "Unregistered domain rejection.");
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

    /// <summary>
    /// Individual row failures when a complete batch was validated.
    /// </summary>
    public System.Collections.Immutable.ImmutableArray<DeliveryIssue> Issues { get; init; } = [];

    private static readonly HashSet<string> _knownCodes = new(StringComparer.Ordinal)
    {
        "archived", "batch_conflict", "dependency", "review_required",
        "duplicate_key", "empty_dashboard", "forbidden",
        "immutable_key", "inactive_account", "incompatible_aggregation",
        "incompatible_grain", "invalid_code", "invalid_dashboard",
        "invalid_dimension", "invalid_field", "invalid_field_type",
        "invalid_fields", "invalid_goal", "invalid_id", "invalid_label",
        "invalid_members", "invalid_metric", "invalid_page",
        "invalid_period", "invalid_request", "invalid_schema",
        "invalid_section", "invalid_widget", "key_too_long",
        "last_admin", "missing_revision", "negative_weight", "not_allowed",
        "not_found", "outside_grid", "overlap", "public_approval_required",
        "report_capacity", "required_field", "schema_conflict", "stale_revision",
        "too_large", "too_many_points", "unauthorized",
        "unknown_field", "unknown_metric",
    };
}

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Persisted outcome of one submission.
/// </summary>
/// <param name="BatchId">
/// Client batch.
/// </param>
/// <param name="Status">
/// Result state.
/// </param>
/// <param name="Inserted">
/// New rows.
/// </param>
/// <param name="Updated">
/// Replaced rows.
/// </param>
/// <param name="Rejected">
/// Refused rows.
/// </param>
/// <param name="Code">
/// Failure code.
/// </param>
/// <param name="Row">
/// First failing position.
/// </param>
/// <param name="Field">
/// Invalid column.
/// </param>
/// <param name="At">
/// Arrival time.
/// </param>
/// <param name="Channel">
/// Origin.
/// </param>
/// <param name="Actor">
/// Audit identity.
/// </param>
/// <param name="Start">
/// Earliest timestamp.
/// </param>
/// <param name="End">
/// Latest timestamp.
/// </param>
public sealed record Receipt(BatchId BatchId, string Status, int Inserted, int Updated, int Rejected,
    string? Code, int? Row, string? Field, DateTime At, string Channel, string Actor, DateTime? Start,
    DateTime? End)
{
    /// <summary>
    /// Matching keys whose stored values were already identical.
    /// </summary>
    public int Unchanged
    {
        get; init;
    }

    /// <summary>
    /// Identifies the schema requested on submission when recorded by the sender.
    /// </summary>
    public int? SchemaVersion
    {
        get; init;
    }

    /// <summary>
    /// Origin of successful validation counts, either a current forecast or a recorded receipt.
    /// Omitted for submissions and stored receipts.
    /// </summary>
    public string? ValidationBasis
    {
        get; init;
    }

    /// <summary>
    /// Live dataset version observed during validation, independent of the submitted version.
    /// </summary>
    public int? CurrentSchemaVersion
    {
        get; init;
    }

    /// <summary>
    /// Indicates that the accepted input volume is recoverable from the receipt.
    /// </summary>
    public bool InputCountKnown { get; init; } = true;

    /// <summary>
    /// Ordered row diagnostics without original values. Older receipts have an empty list.
    /// </summary>
    public ImmutableArray<DeliveryIssue> Issues { get; init; } = [];
}

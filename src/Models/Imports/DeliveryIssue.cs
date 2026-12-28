namespace MetricHarbor.Models;

/// <summary>
/// The first rejected field of one input record.
/// </summary>
/// <param name="Row">
/// One-based position in the submitted chunk.
/// </param>
/// <param name="Field">
/// Field key if the failure concerns one field.
/// </param>
/// <param name="Code">
/// Stable validation code.
/// </param>
public sealed record DeliveryIssue(int Row, string? Field, string Code);

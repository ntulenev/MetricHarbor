using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Result of comparing a delivery window with its configured coverage.
/// </summary>
/// <param name="Window">
/// Local dates and deadline.
/// </param>
/// <param name="Status">
/// Outcome for the reporting window.
/// </param>
/// <param name="Rows">
/// Actual observations.
/// </param>
/// <param name="Missing">
/// Required group values absent.
/// </param>
/// <param name="Batch">
/// Receipt for investigation when available.
/// </param>
public sealed record DeliveryAssessment(ReportingWindow Window, string Status, long Rows,
    ImmutableArray<string> Missing, BatchId? Batch);

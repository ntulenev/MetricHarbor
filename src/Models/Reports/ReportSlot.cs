namespace MetricHarbor.Models;

/// <summary>
/// Tracks one occupied report slot without loading any captured values.
/// </summary>
/// <param name="Expires">
/// UTC release instant.
/// </param>
/// <param name="Status">
/// Current draft, published or withdrawn state.
/// </param>
/// <param name="Correction">
/// Whether the edition replaces another capture.
/// </param>
public sealed record ReportSlot(DateTime Expires, string Status, bool Correction);

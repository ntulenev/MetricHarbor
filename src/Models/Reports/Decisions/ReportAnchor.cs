namespace MetricHarbor.Models;

/// <summary>
/// Locates an exact point in the immutable capture, independent of the current chart or table order.
/// </summary>
/// <param name="Edition">
/// Published snapshot containing the reading.
/// </param>
/// <param name="Widget">
/// Captured widget or secondary axis.
/// </param>
/// <param name="Point">
/// Zero-based position in the captured series, including explicit gaps.
/// </param>
public sealed record ReportAnchor(EditionId Edition, WidgetId Widget, int Point)
{
    /// <summary>
    /// Checks the target against the retained edition, never against a recalculated result.
    /// </summary>
    /// <param name="edition">
    /// Snapshot loaded in the current project.
    /// </param>
    /// <param name="now">
    /// Current UTC time.
    /// </param>
    public void RequireReading(ReportEdition edition, DateTime now)
    {
        if (edition.Id != Edition || edition.Status != "published" || edition.PublishedAt == null ||
            edition.ExpiresAt <= now)
            throw new Rejection("not_found");
        var reading = edition.Readings.SingleOrDefault(item => item.Widget == Widget);
        if (reading == null || Point < 0 || Point >= reading.Data.Points.Length)
            throw new Rejection("invalid_request");
    }
}

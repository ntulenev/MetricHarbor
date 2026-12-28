namespace MetricHarbor.Models;

/// <summary>
/// Validates short user-facing labels.
/// </summary>
public static class Label
{
    /// <summary>
    /// Trims and bounds a required label.
    /// </summary>
    /// <param name="text">
    /// Submitted text.
    /// </param>
    /// <returns>
    /// Validated label.
    /// </returns>
    public static string Require(string? text) =>
        !string.IsNullOrWhiteSpace(text) && text.Length <= MAX_LABEL_LENGTH &&
        !text.Contains('\0')
        ? text.Trim() : throw new Rejection("invalid_label");

    private const int MAX_LABEL_LENGTH = 160;
}

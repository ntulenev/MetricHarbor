namespace MetricHarbor.Models;

/// <summary>
/// A section description, text widget or contextual notice in a dashboard revision.
/// </summary>
/// <param name="Kind">
/// Description, text, information, warning or success.
/// </param>
/// <param name="Placement">
/// Position relative to the chart grid.
/// </param>
/// <param name="Text">
/// Text with optional Markdown emphasis.
/// </param>
/// <param name="Public">
/// Explicit permission for anonymous readers.
/// </param>
/// <param name="Dashboard">
/// Related publication in the same project.
/// </param>
/// <param name="Documentation">
/// Optional HTTPS documentation link.
/// </param>
public sealed record DashboardBlock(string Kind, string Placement, string Text, bool Public,
    DashboardId? Dashboard, string? Documentation)
{
    /// <summary>
    /// Checks the size, style and allowed form of outbound links.
    /// </summary>
    public void Validate()
    {
        if (Kind is not ("description" or "text" or "info" or "warning" or "success") ||
            Placement is not ("above" or "below") || Kind == "description" && Placement != "above" ||
            string.IsNullOrWhiteSpace(Text) || Text.Length > TEXT_LIMIT || Text.Contains('\0'))
            throw new Rejection("invalid_section");
        if (Documentation is { } url && (url.Length > LINK_LIMIT ||
            !url.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
            url.Any(c => char.IsControl(c) || char.IsWhiteSpace(c) || c == '\\') ||
            !Uri.TryCreate(url, UriKind.Absolute, out var link) || link.Scheme != Uri.UriSchemeHttps ||
            link.Host.Length == 0 || !string.IsNullOrEmpty(link.UserInfo)))
            throw new Rejection("invalid_section");
    }

    private const int TEXT_LIMIT = 4000;
    private const int LINK_LIMIT = 2048;
}

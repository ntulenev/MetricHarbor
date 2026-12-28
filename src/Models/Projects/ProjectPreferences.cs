namespace MetricHarbor.Models;

/// <summary>
/// Display choices independent of source timestamps and public addresses.
/// </summary>
/// <param name="Name">
/// Proposed workspace name.
/// </param>
/// <param name="Description">
/// Workspace summary.
/// </param>
/// <param name="Landing">
/// Dashboard and optional page path.
/// </param>
/// <param name="Zone">
/// Display time zone.
/// </param>
public sealed record ProjectPreferences(string Name, string Description, string Landing, string Zone)
{
    /// <summary>
    /// Checks preferences against current published destinations.
    /// </summary>
    /// <param name="links">
    /// Available published paths.
    /// </param>
    public void Validate(IEnumerable<string> links)
    {
        const int DESCRIPTION_LIMIT = 500;
        Label.Require(Name);
        if (Description == null || Description.Length > DESCRIPTION_LIMIT ||
            Landing == null || Landing.Length > 0 && !links.Contains(Landing) ||
            string.IsNullOrWhiteSpace(Zone) || !TimeZoneInfo.TryFindSystemTimeZoneById(Zone, out _))
            throw new Rejection("invalid_request");
    }
}

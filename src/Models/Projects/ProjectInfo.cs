namespace MetricHarbor.Models;

/// <summary>
/// Project metadata visible to a member or portal operator.
/// </summary>
/// <param name="Id">
/// Project identity.
/// </param>
/// <param name="Slug">
/// Stable address.
/// </param>
/// <param name="Name">
/// Display name.
/// </param>
/// <param name="Archived">
/// Archive status.
/// </param>
/// <param name="Revision">
/// Roster version.
/// </param>
/// <param name="Role">
/// Local role.
/// </param>
/// <param name="Admins">
/// Administrators.
/// </param>
/// <param name="LastImportedAt">
/// Latest data arrival.
/// </param>
/// <param name="AnonymousViewer">
/// Whether the project permits anonymous viewing.
/// </param>
/// <param name="PublicAddress">
/// Current address available to a project administrator.
/// </param>
/// <param name="Landing">
/// Preferred published page path.
/// </param>
/// <param name="Zone">
/// Display time zone for project activity timestamps.
/// </param>
/// <param name="LandingUnavailable">
/// Indicates that the published destination was removed.
/// </param>
public sealed record ProjectInfo(ProjectId Id, ProjectSlug Slug, string Name, bool Archived, long Revision,
    string? Role, System.Collections.Immutable.ImmutableArray<string> Admins, DateTime? LastImportedAt,
    bool AnonymousViewer, ProjectId? PublicAddress, string Landing = "",
    string Zone = "UTC", bool LandingUnavailable = false);

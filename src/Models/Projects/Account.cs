namespace MetricHarbor.Models;

/// <summary>
/// Registered user and current portal privileges.
/// </summary>
/// <param name="Id">
/// Local identifier.
/// </param>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="Portal">
/// Portal authority.
/// </param>
/// <param name="Blocked">
/// Block status.
/// </param>
/// <param name="Revision">
/// Version.
/// </param>
public sealed record Account(UserId Id, string Name, bool Portal, bool Blocked, long Revision);

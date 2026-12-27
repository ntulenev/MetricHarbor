using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Administrative form fields.
/// </summary>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="Role">
/// Membership role.
/// </param>
/// <param name="Blocked">
/// Suspension state.
/// </param>
public sealed record ChangeInput(string? Name = null, string? Role = null, bool? Blocked = null);

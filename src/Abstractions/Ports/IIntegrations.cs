using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Requires a local administrator to manage the service directory.
/// </summary>
public interface IIntegrations
{
    /// <summary>
    /// Lists grants belonging to this project.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Integration bindings.
    /// </returns>
    Task<IntegrationGrant[]> ListAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Issues a scoped grant or revokes the existing binding.
    /// </summary>
    /// <param name="actor">
    /// Verified caller.
    /// </param>
    /// <param name="project">
    /// Project being accessed.
    /// </param>
    /// <param name="input">
    /// Validated command.
    /// </param>
    /// <param name="id">
    /// Resource identity.
    /// </param>
    /// <param name="expected">
    /// Version expected by the caller.
    /// </param>
    /// <param name="token">
    /// Cancellation signal.
    /// </param>
    /// <returns>
    /// Saved binding.
    /// </returns>
    Task<IntegrationGrant> SaveAsync(Actor actor, ProjectId project, IntegrationGrant? input,
        IntegrationId id, long expected, CancellationToken token);
}

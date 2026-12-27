using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Identifies the single configured portal owner.
/// </summary>
public interface IBootstrap
{
    /// <summary>
    /// Matches both issuer and subject.
    /// </summary>
    /// <param name="actor">
    /// Verified identity.
    /// </param>
    /// <returns>
    /// Whether the identity is the bootstrap admin.
    /// </returns>
    bool Matches(Actor actor);

    /// <summary>
    /// Whether the installation permits anonymous project viewing.
    /// </summary>
    bool SharingAllowed
    {
        get;
    }
}

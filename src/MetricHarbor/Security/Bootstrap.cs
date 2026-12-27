using MetricHarbor.Abstractions;
using MetricHarbor.Models;

using Microsoft.Extensions.Options;

namespace MetricHarbor;

/// <summary>
/// Compares the trusted login with the configured initial administrator.
/// </summary>
internal sealed class Bootstrap : IBootstrap
{
    /// <summary>
    /// Captures the configured owner identity.
    /// </summary>
    /// <param name="options">
    /// Validated identity options.
    /// </param>
    public Bootstrap(IOptions<IdentityOptions> options)
    {
        _options = options.Value;
    }
    /// <inheritdoc/>
    public bool Matches(Actor actor) => actor.Issuer == _options.Issuer && actor.Subject == _options.Owner &&
        !actor.Service;
    /// <inheritdoc/>
    public bool SharingAllowed => _options.AllowPublicViewing && !_options.Demo;

    private readonly IdentityOptions _options;
}

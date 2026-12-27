using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Identity provider and bootstrap settings.
/// </summary>
internal sealed class IdentityOptions
{
    /// <summary>
    /// Canonical OIDC issuer.
    /// </summary>
    public string Issuer { get; init; } = "";
    /// <summary>
    /// Subject eligible for the initial administrator assignment.
    /// </summary>
    public string Owner { get; init; } = "";
    /// <summary>
    /// Public portal origin.
    /// </summary>
    public string Origin { get; init; } = "";
    /// <summary>
    /// OIDC browser application identifier.
    /// </summary>
    public string ClientId { get; init; } = "harbor";
    /// <summary>
    /// Optional secret for a confidential client.
    /// </summary>
    public string? Secret
    {
        get; init;
    }
    /// <summary>
    /// Enables an isolated, published-only deployment.
    /// </summary>
    public bool Demo
    {
        get; init;
    }
    /// <summary>
    /// Installation policy allowing administrators to share published projects.
    /// </summary>
    public bool AllowPublicViewing { get; init; } = true;
}

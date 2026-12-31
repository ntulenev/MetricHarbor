using System.Text.Json.Serialization;

namespace MetricHarbor;

/// <summary>
/// Describes the identity provider for one protected HTTP resource.
/// </summary>
/// <param name="Resource">
/// Absolute resource identifier expected in access tokens.
/// </param>
/// <param name="AuthorizationServers">
/// Issuers allowed to authorize access to this resource.
/// </param>
internal sealed record ProtectedResource(string Resource,
    [property: JsonPropertyName("authorization_servers")] string[] AuthorizationServers);

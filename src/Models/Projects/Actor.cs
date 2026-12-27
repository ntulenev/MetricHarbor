namespace MetricHarbor.Models;

/// <summary>
/// Trusted identity supplied by the authentication adapter.
/// </summary>
/// <param name="Issuer">
/// Authority.
/// </param>
/// <param name="Subject">
/// Subject at that authority.
/// </param>
/// <param name="Name">
/// Display name.
/// </param>
/// <param name="Service">
/// Whether this is a service credential.
/// </param>
/// <param name="Channel">
/// Origin of the request.
/// </param>
public sealed record Actor(string Issuer, string Subject, string Name, bool Service = false, string Channel =
    "rest")
{
    /// <summary>
    /// Unauthenticated visitor used only by the public read routes.
    /// </summary>
    public static Actor Visitor { get; } = new(string.Empty, string.Empty, "Visitor", Channel: "public");
}

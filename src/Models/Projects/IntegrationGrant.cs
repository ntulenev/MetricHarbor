using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Limits a service principal to one project and an explicit resource list.
/// </summary>
/// <param name="Id">
/// Grant identity.
/// </param>
/// <param name="ProjectId">
/// Project.
/// </param>
/// <param name="Subject">
/// Issuer subject.
/// </param>
/// <param name="Profile">
/// Restricted profile.
/// </param>
/// <param name="Datasets">
/// Permitted datasets.
/// </param>
/// <param name="Expires">
/// Expiry instant.
/// </param>
/// <param name="Revoked">
/// Revocation flag.
/// </param>
/// <param name="Revision">
/// Revision.
/// </param>
/// <param name="LastUsed">
/// Last successful use.
/// </param>
/// <param name="Author">
/// Account that issued this grant.
/// </param>
public sealed record IntegrationGrant(IntegrationId Id, ProjectId ProjectId, string Subject, string Profile,
    ImmutableArray<DatasetId> Datasets, DateTime Expires, bool Revoked, long Revision, DateTime? LastUsed,
    UserId? Author = null)
{
    /// <summary>
    /// Checks the stored identity and scope independently of current expiration or revocation.
    /// </summary>
    /// <returns>
    /// Whether this grant could have been issued with the given attributes.
    /// </returns>
    public bool IsWellFormed() =>
        Id != null && ProjectId != null && Revision > 0 && !string.IsNullOrWhiteSpace(Subject) &&
        Expires.Kind == DateTimeKind.Utc && Profile is "viewer" or "writer" or "monitor" or "author" &&
        !Datasets.IsDefaultOrEmpty && Datasets.All(d => d != null) &&
        Datasets.Distinct().Count() == Datasets.Length;

    /// <summary>
    /// Checks the profile, scope and lifetime before issuance or access.
    /// </summary>
    /// <param name="now">
    /// Current UTC instant.
    /// </param>
    public void Validate(DateTime now)
    {
        if (Revoked || Expires <= now || !IsWellFormed())
            throw new Rejection("forbidden");
    }

    /// <summary>
    /// Permanently revokes a binding at its current revision.
    /// </summary>
    /// <param name="expected">
    /// Version checked by the owner.
    /// </param>
    /// <returns>
    /// Revoked grant.
    /// </returns>
    public IntegrationGrant Revoke(long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (Revoked)
            throw new Rejection("forbidden");
        return this with
        {
            Revoked = true,
            Revision = Revision + 1
        };
    }
}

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
public sealed record IntegrationGrant(IntegrationId Id, ProjectId ProjectId, string Subject, string Profile, ImmutableArray<DatasetId> Datasets, DateTime Expires, bool Revoked, long Revision, DateTime? LastUsed, UserId? Author = null)
{
    /// <summary>
    /// Checks the profile, scope and lifetime before issuance or access.
    /// </summary>
    /// <param name="now">
    /// Current UTC instant.
    /// </param>
    public void Validate(DateTime now)
    {
        if (Revoked || Expires <= now || Expires.Kind != DateTimeKind.Utc || Profile is not ("viewer" or "writer") ||
            Datasets.IsDefaultOrEmpty || Datasets.Any(d => d == null) || Datasets.Distinct().Count() != Datasets.Length || string.IsNullOrWhiteSpace(Subject))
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

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Records the source and audience state verified by one editor.
/// </summary>
/// <param name="Reviewer">
/// Reviewer identity.
/// </param>
/// <param name="At">
/// Preview time.
/// </param>
/// <param name="Audience">
/// Project revision at preview.
/// </param>
/// <param name="Sources">
/// Verified versions and delivery times.
/// </param>
public sealed record ProposalCheck(UserId Reviewer, DateTime At, long Audience,
    ImmutableArray<ProposalSource> Sources);

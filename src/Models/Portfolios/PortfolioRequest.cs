using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// One consistent comparison over complete local calendar days.
/// </summary>
/// <param name="From">
/// First local date.
/// </param>
/// <param name="To">
/// Exclusive end date.
/// </param>
/// <param name="Selections">
/// One publication per project.
/// </param>
/// <param name="Disjoint">
/// Member attestation that the populations do not overlap.
/// </param>
public sealed record PortfolioRequest(
    DateOnly From, DateOnly To, ImmutableArray<PortfolioSelection> Selections, bool Disjoint)
{
    /// <summary>
    /// Bounds the read and rejects duplicate projects and implicit version selection.
    /// </summary>
    public void Validate()
    {
        if (Selections.IsDefaultOrEmpty || Selections.Length > MAX_PROJECTS ||
            Selections.Any(s => s?.Project == null || s.Dashboard == null || s.Key == null ||
                s.Version < 1) || Selections.DistinctBy(s => s.Project).Count() != Selections.Length)
            throw new Rejection("invalid_request");
        if (From >= To || To.DayNumber - From.DayNumber > MAX_DAYS)
            throw new Rejection("invalid_period");
    }

    /// <summary>
    /// Maximum number of distinct projects in one comparison.
    /// </summary>
    public const int MAX_PROJECTS = 5;
    private const int MAX_DAYS = 731;
}

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Retention breakdown and calendar projection for active team schedules.
/// </summary>
/// <param name="Drafts">
/// Retained drafts awaiting a decision.
/// </param>
/// <param name="Published">
/// Retained published editions.
/// </param>
/// <param name="Withdrawn">
/// Retained withdrawn editions.
/// </param>
/// <param name="Corrections">
/// Corrections already included in the three status counts.
/// </param>
/// <param name="Runs">
/// Projected draft attempts before the end of the window.
/// </param>
/// <param name="Constraint">
/// First run with insufficient space.
/// </param>
/// <param name="Pauses">
/// Independent projections for each eligible schedule.
/// </param>
public sealed record CapacityPlan(int Drafts, int Published, int Withdrawn, int Corrections,
    int Runs, RunConstraint? Constraint, ImmutableArray<PauseImpact> Pauses);

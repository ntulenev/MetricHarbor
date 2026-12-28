using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Revision-bound preferences and navigation choices.
/// </summary>
/// <param name="Revision">
/// Project revision.
/// </param>
/// <param name="Preferences">
/// Saved choices.
/// </param>
/// <param name="Request">
/// Name pending approval.
/// </param>
/// <param name="Changed">
/// Latest activity.
/// </param>
/// <param name="Links">
/// Available destinations.
/// </param>
public sealed record ProjectSettings(long Revision, ProjectPreferences Preferences, string? Request,
    DateTime? Changed, ImmutableArray<ProjectDestination> Links);

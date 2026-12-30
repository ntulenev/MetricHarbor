using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// The proposed local dashboard or the previously saved draft for the same template.
/// </summary>
/// <param name="Dashboard">
/// Existing dashboard or an independent draft.
/// </param>
/// <param name="Readings">
/// Destination readings in widget order, populated only for unsaved previews.
/// </param>
/// <param name="Existing">
/// Whether the project already has a dashboard for this template.
/// </param>
/// <param name="AudienceRevision">
/// Project revision at review time.
/// </param>
/// <param name="AnonymousViewer">
/// Whether publishing would share the layout with anonymous visitors.
/// </param>
public sealed record TemplateReview(Dashboard Dashboard, ImmutableArray<Series> Readings, bool Existing,
    long AudienceRevision, bool AnonymousViewer);

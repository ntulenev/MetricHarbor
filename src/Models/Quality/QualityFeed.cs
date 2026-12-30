using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// A bounded page of delivery events in commit order for one project.
/// </summary>
/// <param name="Events">
/// Visible changes after the requested cursor.
/// </param>
/// <param name="NextCursor">
/// Last delivered sequence, unchanged on an empty page.
/// </param>
/// <param name="HasMore">
/// Whether another visible change exists.
/// </param>
public sealed record QualityFeed(ImmutableArray<QualityEvent> Events, string NextCursor, bool HasMore);

namespace MetricHarbor.Models;

/// <summary>
/// Private inbox or member notifications for published reports.
/// </summary>
/// <param name="Subscribed">
/// Member opted into new reports.
/// </param>
/// <param name="Items">
/// Accessible report summaries.
/// </param>
public sealed record ReviewFeed(bool Subscribed,
    System.Collections.Immutable.ImmutableArray<ReviewNotice> Items);

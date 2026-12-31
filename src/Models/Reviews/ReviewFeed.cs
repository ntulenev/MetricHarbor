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
/// <param name="Total">
/// Total visible items at the time of this snapshot.
/// </param>
/// <param name="Cursor">
/// Offset of the first item on this page.
/// </param>
/// <param name="NextCursor">
/// Offset for the next page, absent when the last item is visible.
/// </param>
public sealed record ReviewFeed(bool Subscribed,
    System.Collections.Immutable.ImmutableArray<ReviewNotice> Items, int Total, int Cursor, int? NextCursor);

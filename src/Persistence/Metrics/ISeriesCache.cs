using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Reuses immutable unfiltered results within the same data generation.
/// </summary>
public interface ISeriesCache
{
    /// <summary>
    /// Looks up points by definition, range and dataset generation.
    /// </summary>
    /// <param name="key">
    /// Generation-specific lookup key.
    /// </param>
    /// <returns>
    /// Cached values or null on miss.
    /// </returns>
    ImmutableArray<Point>? Find(string key);

    /// <summary>
    /// Records a small, unfiltered aggregate.
    /// </summary>
    /// <param name="key">
    /// Generation-specific lookup key.
    /// </param>
    /// <param name="points">
    /// Values without caller metadata.
    /// </param>
    void Remember(string key, ImmutableArray<Point> points);
}

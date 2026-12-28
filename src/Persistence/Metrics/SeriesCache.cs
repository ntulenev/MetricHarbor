using System.Collections.Immutable;

using MetricHarbor.Models;

using Microsoft.Extensions.Options;

namespace MetricHarbor.Persistence;

/// <summary>
/// Bounds cached series by both entry count and points per entry.
/// </summary>
public sealed class SeriesCache : ISeriesCache
{
    /// <summary>
    /// Reads the per-installation cache setting.
    /// </summary>
    /// <param name="options">
    /// Database options validated by the host.
    /// </param>
    public SeriesCache(IOptions<DatabaseOptions> options)
    {
        _enabled = options.Value.CacheSeries;
    }

    /// <inheritdoc/>
    public ImmutableArray<Point>? Find(string key)
    {
        lock (_entries)
        {
            if (_entries.TryGetValue(key, out var points))
                return points;
            return null;
        }
    }

    /// <inheritdoc/>
    public void Remember(string key, ImmutableArray<Point> points)
    {
        const int MAXIMUM_ENTRIES = 512;
        const int MAXIMUM_POINTS = 1200;
        if (!_enabled || points.Length > MAXIMUM_POINTS)
            return;
        lock (_entries)
        {
            if (_entries.ContainsKey(key))
                return;
            if (_entries.Count >= MAXIMUM_ENTRIES)
                _entries.Remove(_order.Dequeue());
            _entries.Add(key, points);
            _order.Enqueue(key);
        }
    }

    private readonly bool _enabled;
    private readonly Queue<string> _order = new();
    private readonly Dictionary<string, ImmutableArray<Point>> _entries = new(StringComparer.Ordinal);
}

using System.Collections.Immutable;

using MetricHarbor.Abstractions;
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
            {
                Record("hit");
                return points;
            }
            Record(_enabled ? "miss" : "disabled");
            return null;
        }
    }

    /// <inheritdoc/>
    public void Remember(string key, ImmutableArray<Point> points)
    {
        const int MAXIMUM_ENTRIES = 512;
        const int MAXIMUM_POINTS = 25_000;
        const int TOTAL_POINTS = 200_000;
        const int MAX_LABEL_CHARS = 2_000_000;
        if (!_enabled)
            return;
        var characters = points.Sum(p => (p.Date?.Length ?? 0) + (p.Group?.Length ?? 0) +
            (p.Rate?.Numerator?.Length ?? 0) + (p.Rate?.Denominator?.Length ?? 0));
        if (points.Length > MAXIMUM_POINTS || characters > MAX_LABEL_CHARS)
        {
            Record("excluded");
            return;
        }
        lock (_entries)
        {
            if (_entries.ContainsKey(key))
            {
                Record("duplicate");
                return;
            }
            while (_entries.Count >= MAXIMUM_ENTRIES || _size + points.Length > TOTAL_POINTS ||
                _labels + characters > MAX_LABEL_CHARS)
            {
                var old = _order.Dequeue();
                _size -= _entries[old.Key].Length;
                _labels -= old.Characters;
                _entries.Remove(old.Key);
                Record("eviction");
            }
            _size += points.Length;
            _labels += characters;
            _entries.Add(key, points);
            _order.Enqueue((key, characters));
        }
    }

    private static void Record(string outcome) =>
        Operations.SeriesCache.Add(1, new KeyValuePair<string, object?>("outcome", outcome));

    private int _size;
    private int _labels;
    private readonly bool _enabled;
    private readonly Queue<(string Key, int Characters)> _order = new();
    private readonly Dictionary<string, ImmutableArray<Point>> _entries = new(StringComparer.Ordinal);
}

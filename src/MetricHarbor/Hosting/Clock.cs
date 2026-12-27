using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Supplies host time to application operations.
/// </summary>
internal sealed class Clock : IClock
{
    /// <inheritdoc/>
    public DateTime Now => DateTime.UtcNow;
}

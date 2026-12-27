using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Supplies UTC time to application operations.
/// </summary>
public interface IClock
{
    /// <summary>
    /// Current UTC instant.
    /// </summary>
    DateTime Now
    {
        get;
    }
}

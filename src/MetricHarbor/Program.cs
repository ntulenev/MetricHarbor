using MetricHarbor.Models;

namespace MetricHarbor;

/// <summary>
/// Provides the HTTP entry point and integration test marker.
/// </summary>
public static class Program
{
    /// <summary>
    /// Dispatches host commands.
    /// </summary>
    /// <param name="args">
    /// Process arguments.
    /// </param>
    /// <returns>
    /// Completion of the host or migration.
    /// </returns>
    public static Task Main(string[] args) => Composition.RunAsync(args);
}

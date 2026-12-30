using System.Collections.Immutable;

using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Provides bounded samples for a validated draft before saving.
/// </summary>
public interface IDraftPreview
{
    /// <summary>
    /// Uses ordinary dashboard queries to preview a private design.
    /// </summary>
    /// <param name="draft">
    /// Private design.
    /// </param>
    /// <param name="catalog">
    /// Resolved bindings.
    /// </param>
    /// <returns>
    /// Samples in widget order.
    /// </returns>
    Task<ImmutableArray<Series>> PreviewAsync(Dashboard draft, MetricDefinition[] catalog);
}

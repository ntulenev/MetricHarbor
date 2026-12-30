using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Moves compatible published definitions within a locked project.
/// </summary>
public interface ISourceSwitcher
{
    /// <summary>
    /// Creates new immutable versions for each affected consumer.
    /// </summary>
    /// <param name="project">
    /// Locked project.
    /// </param>
    /// <param name="pair">
    /// Authorized source and replacement.
    /// </param>
    /// <param name="publisher">
    /// Administrator authorizing this migration.
    /// </param>
    /// <returns>
    /// Completion after all previews pass.
    /// </returns>
    Task SwitchAsync(ProjectId project, SourcePair pair, UserId publisher);
}

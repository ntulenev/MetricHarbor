using MetricHarbor.Models;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Persists project-scoped selections and personal favorites.
/// </summary>
public interface IViewStore
{
    /// <summary>
    /// Reads views in the current account and project.
    /// </summary>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="owner">
    /// Current account identifier.
    /// </param>
    /// <param name="dashboard">
    /// Target dashboard.
    /// </param>
    /// <param name="defaultsOnly">
    /// Restrict the result to the current account's personal page defaults.
    /// </param>
    /// <returns>
    /// Visible views for the dashboard.
    /// </returns>
    Task<LiveView[]> ListAsync(ProjectId project, UserId owner, DashboardId dashboard, bool defaultsOnly);

    /// <summary>
    /// Finds a private or shared selection visible to this account.
    /// </summary>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="owner">
    /// Current account identifier.
    /// </param>
    /// <param name="id">
    /// Saved view identifier.
    /// </param>
    /// <returns>
    /// The selection or null.
    /// </returns>
    Task<LiveView?> FindAsync(ProjectId project, UserId owner, ViewId id);

    /// <summary>
    /// Looks up a team selection for authorized project jobs.
    /// </summary>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="id">
    /// Saved view identifier.
    /// </param>
    /// <returns>
    /// The shared selection or null.
    /// </returns>
    Task<LiveView?> TeamAsync(ProjectId project, ViewId id);

    /// <summary>
    /// Writes a checked view while holding the project lock.
    /// </summary>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="owner">
    /// Current account identifier.
    /// </param>
    /// <param name="view">
    /// Validated selection and publication.
    /// </param>
    /// <returns>
    /// Completion of the write.
    /// </returns>
    Task SaveAsync(ProjectId project, UserId owner, LiveView view);

    /// <summary>
    /// Removes an authorized selection while holding the project lock.
    /// </summary>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="id">
    /// Saved view identifier.
    /// </param>
    /// <returns>
    /// Completion of the removal.
    /// </returns>
    Task RemoveAsync(ProjectId project, ViewId id);

    /// <summary>
    /// Lists personal favorites that are still published.
    /// </summary>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="owner">
    /// Current account identifier.
    /// </param>
    /// <returns>
    /// Favorite dashboard identifiers.
    /// </returns>
    Task<DashboardId[]> FavoritesAsync(ProjectId project, UserId owner);

    /// <summary>
    /// Changes one dashboard favorite without affecting other accounts.
    /// </summary>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="owner">
    /// Current account identifier.
    /// </param>
    /// <param name="dashboard">
    /// Target dashboard.
    /// </param>
    /// <param name="selected">
    /// Desired favorite state.
    /// </param>
    /// <returns>
    /// Completion of the change.
    /// </returns>
    Task FavoriteAsync(ProjectId project, UserId owner, DashboardId dashboard, bool selected);
}

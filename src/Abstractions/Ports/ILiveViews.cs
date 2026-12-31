using MetricHarbor.Models;

namespace MetricHarbor.Abstractions.Ports;

/// <summary>
/// Coordinates authorized access to saved dashboard selections.
/// </summary>
public interface ILiveViews
{
    /// <summary>
    /// Lists selections available on a dashboard.
    /// </summary>
    /// <param name="actor">
    /// Caller requesting this operation.
    /// </param>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="dashboard">
    /// Target dashboard.
    /// </param>
    /// <param name="defaultsOnly">
    /// Restrict the result to the current account's personal page defaults.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Visible selections.
    /// </returns>
    Task<LiveView[]> ListAsync(Actor actor, ProjectId project, DashboardId dashboard,
        bool defaultsOnly, CancellationToken token);

    /// <summary>
    /// Opens a validated selection.
    /// </summary>
    /// <param name="actor">
    /// Caller requesting this operation.
    /// </param>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="id">
    /// Saved view identifier.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Current resolved view.
    /// </returns>
    Task<LiveView> OpenAsync(Actor actor, ProjectId project, ViewId id, CancellationToken token);

    /// <summary>
    /// Creates or updates a view.
    /// </summary>
    /// <param name="actor">
    /// Caller requesting this operation.
    /// </param>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="id">
    /// Saved view identifier.
    /// </param>
    /// <param name="input">
    /// Proposed name, page and selection.
    /// </param>
    /// <param name="expected">
    /// Expected saved revision for an edit.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Saved selection.
    /// </returns>
    Task<LiveView> SaveAsync(Actor actor, ProjectId project, ViewId? id, ViewInput input,
        long? expected, CancellationToken token);

    /// <summary>
    /// Deletes an authorized selection.
    /// </summary>
    /// <param name="actor">
    /// Caller requesting this operation.
    /// </param>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="id">
    /// Saved view identifier.
    /// </param>
    /// <param name="expected">
    /// Expected saved revision for an edit.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// The removed selection.
    /// </returns>
    Task<LiveView> RemoveAsync(Actor actor, ProjectId project, ViewId id, long expected,
        CancellationToken token);

    /// <summary>
    /// Lists favorites for the current member.
    /// </summary>
    /// <param name="actor">
    /// Caller requesting this operation.
    /// </param>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Favorite dashboard identifiers.
    /// </returns>
    Task<DashboardId[]> FavoritesAsync(Actor actor, ProjectId project, CancellationToken token);

    /// <summary>
    /// Changes one personal favorite.
    /// </summary>
    /// <param name="actor">
    /// Caller requesting this operation.
    /// </param>
    /// <param name="project">
    /// Authorized project.
    /// </param>
    /// <param name="dashboard">
    /// Target dashboard.
    /// </param>
    /// <param name="selected">
    /// Desired favorite state.
    /// </param>
    /// <param name="token">
    /// Request cancellation.
    /// </param>
    /// <returns>
    /// Favorite dashboard identifiers.
    /// </returns>
    Task<DashboardId[]> FavoriteAsync(Actor actor, ProjectId project, DashboardId dashboard,
        bool selected, CancellationToken token);
}

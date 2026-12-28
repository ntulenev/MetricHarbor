using MetricHarbor.Abstractions;
using MetricHarbor.Models;

using Npgsql;

namespace MetricHarbor.Persistence;

/// <summary>
/// Runs the versioned project operation procedures under a locked project.
/// </summary>
public sealed class WorkspaceStore : IWorkspaceStore
{
    /// <summary>
    /// Uses the connection already holding the project lock.
    /// </summary>
    /// <param name="db">
    /// Scoped transaction commands.
    /// </param>
    public WorkspaceStore(ISql db)
    {
        _db = db;
    }

    /// <inheritdoc/>
    public async Task<string> ExecuteAsync(ProjectId project, UserId user, string action, Guid? request,
        string payload)
    {
        try
        {
            var results = await _db.QueryAsync(
                "select workspace_run($1,$2,$3,$4::uuid,$5::jsonb)::text",
                r => r.GetString(0), project.Value, user.Value, action, request, payload);
            return results.Single();
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.RaiseException &&
            e.MessageText is "forbidden" or "invalid_request" or "stale_revision" or "not_found"
                or "batch_conflict" or "dependency" or "too_large" or "schema_conflict")
        {
            throw new Rejection(e.MessageText);
        }
        catch (PostgresException e) when (e.SqlState.StartsWith("22", StringComparison.Ordinal))
        {
            throw new Rejection("invalid_request");
        }
    }

    private readonly ISql _db;
}

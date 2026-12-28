namespace MetricHarbor.Models;

/// <summary>
/// Authorizes project operations independently of API and storage adapters.
/// </summary>
public static class WorkspaceAction
{
    /// <summary>
    /// Checks the actor and action before accessing project-specific operational data.
    /// </summary>
    /// <param name="scope">
    /// Locked project and current role.
    /// </param>
    /// <param name="action">
    /// Command name or read model name.
    /// </param>
    /// <param name="write">
    /// Whether the request changes state.
    /// </param>
    public static void Demand(Scope scope, string action, bool write)
    {
        if (scope.Allowed != null || scope.Channel is "demo" or "public")
            throw new Rejection("forbidden");
        if (write && scope.Project.Archived)
            throw new Rejection("archived");
        var roles = (action, write) switch
        {
            ("access-review", false) => "admin",
            ("expect" or "revoke-selected" or "label-field", true) => "admin",
            ("history" or "find-rows" or "correct" or "undo", true) => "admin editor",
            ("health" or "migration-panel", false) => "admin editor",
            ("inspect" or "stage" or "template" or "begin-file" or "apply-file" or "pause-upload"
                or "resume-upload" or "cancel-upload", true) => "admin editor",
            ("abandon" or "compare" or "begin-migration" or "cutover" or "rollback", true) => "admin",
            ("backups", false) => "admin portal",
            ("grant-backup" or "revoke-backup", true) => "portal",
            ("configuration" or "backup" or "verify" or "recover" or "cancel" or "retry"
                or "schedule" or "expire", true) => "admin",
            _ => throw new Rejection("invalid_request")
        };
        scope.Demand(roles);
    }
}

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
        scope.Demand(Roles(action, write));
    }

    /// <summary>
    /// Returns permitted roles for the registered operation.
    /// </summary>
    /// <param name="action">
    /// Stable v1 operation.
    /// </param>
    /// <param name="write">
    /// Whether this operation accepts a request identity.
    /// </param>
    /// <returns>
    /// Project roles allowed to enter this workflow.
    /// </returns>
    public static string Roles(string action, bool write) => (action, write) switch
    {
        ("access-review", false) => "admin",
        ("health", false) => "admin editor",
        ("backups", false) => "admin portal",
        ("migration-panel", false) => "admin editor",
        ("grant-backup", true) => "portal",
        ("revoke-backup", true) => "portal",
        ("configuration", true) => "admin",
        ("backup", true) => "admin",
        ("schedule", true) => "admin",
        ("cancel", true) => "admin",
        ("verify", true) => "admin",
        ("retry", true) => "admin",
        ("expire", true) => "admin",
        ("recover", true) => "admin",
        ("history", true) => "admin editor",
        ("revoke-selected", true) => "admin",
        ("expect", true) => "admin",
        ("label-field", true) => "admin",
        ("find-rows", true) => "admin editor",
        ("correct", true) => "admin editor",
        ("undo", true) => "admin editor",
        ("inspect", true) => "admin editor",
        ("stage", true) => "admin editor",
        ("template", true) => "admin editor",
        ("begin-file", true) => "admin editor",
        ("begin-migration", true) => "admin",
        ("pause-upload", true) => "admin editor",
        ("resume-upload", true) => "admin editor",
        ("cancel-upload", true) => "admin editor",
        ("apply-file", true) => "admin editor",
        ("takeover", true) => "admin",
        ("compare", true) => "admin",
        ("abandon", true) => "admin",
        ("cutover", true) => "admin",
        ("rollback", true) => "admin",
        _ => throw new Rejection("invalid_request")
    };

    /// <summary>
    /// Read-only panels exposed in this release.
    /// </summary>
    public static IEnumerable<string> Panels =>
    [
        "access-review", "health", "backups", "migration-panel"
    ];

    /// <summary>
    /// Operations requiring a caller-supplied request identity.
    /// </summary>
    public static IEnumerable<string> Commands =>
    [
        "grant-backup", "revoke-backup", "configuration", "backup", "schedule", "cancel", "verify",
        "retry", "expire", "recover", "history", "revoke-selected", "expect", "label-field", "find-rows",
        "correct", "undo", "inspect", "stage", "template", "begin-file", "begin-migration",
        "pause-upload", "resume-upload", "cancel-upload", "apply-file", "compare", "abandon", "cutover",
        "rollback", "takeover"
    ];
}

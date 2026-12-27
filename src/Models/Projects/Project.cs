using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Protects the membership roster and archive status of one project.
/// </summary>
public sealed class Project
{
    /// <summary>
    /// Restores a validated project and its active roster.
    /// </summary>
    /// <param name="id">
    /// Project identity.
    /// </param>
    /// <param name="slug">
    /// Stable route.
    /// </param>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="archived">
    /// Archive flag.
    /// </param>
    /// <param name="revision">
    /// Current version.
    /// </param>
    /// <param name="members">
    /// Memberships.
    /// </param>
    /// <param name="anonymousViewer">
    /// Whether visitors can read published content without signing in.
    /// </param>
    public Project(ProjectId id, ProjectSlug slug, string name, bool archived, long revision,
        ImmutableArray<Member> members, bool anonymousViewer = false)
    {
        ArgumentNullException.ThrowIfNull(id);
        ArgumentNullException.ThrowIfNull(slug);
        if (!members.Any(m => m.Role == "admin"))
            throw new Rejection("last_admin");
        if (revision < 1 || members.Select(m => m.UserId).Distinct().Count() != members.Length ||
            members.Any(m => m.Role is not ("admin" or "editor" or "viewer") || m.UserId == null))
            throw new Rejection("invalid_members");
        Id = id;
        Slug = slug;
        Name = Label.Require(name);
        Archived = archived;
        Revision = revision;
        Members = members;
        AnonymousViewer = !archived && anonymousViewer;
    }
    /// <summary>
    /// Stable project identity.
    /// </summary>
    public ProjectId Id
    {
        get;
    }
    /// <summary>
    /// Human-readable project address.
    /// </summary>
    public ProjectSlug Slug
    {
        get;
    }
    /// <summary>
    /// Current display name.
    /// </summary>
    public string Name
    {
        get;
    }
    /// <summary>
    /// Whether ordinary operations are suspended.
    /// </summary>
    public bool Archived
    {
        get;
    }
    /// <summary>
    /// Whether this active project allows anonymous viewing of published content.
    /// </summary>
    public bool AnonymousViewer
    {
        get;
    }

    /// <summary>
    /// Version of project settings and membership.
    /// </summary>
    public long Revision
    {
        get;
    }
    /// <summary>
    /// Immutable roster of assigned accounts.
    /// </summary>
    public ImmutableArray<Member> Members
    {
        get;
    }

    /// <summary>
    /// Assigns the first administrator atomically.
    /// </summary>
    /// <param name="slug">
    /// Requested route.
    /// </param>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="admin">
    /// Active administrator.
    /// </param>
    /// <returns>
    /// New project.
    /// </returns>
    public static Project Create(ProjectSlug slug, string name, UserId admin) =>
        new(new ProjectId(Guid.NewGuid()), slug, name, false, 1, [new Member(admin, "admin")]);

    /// <summary>
    /// Looks up a local role.
    /// </summary>
    /// <param name="user">
    /// Account being checked.
    /// </param>
    /// <returns>
    /// Role or null for a nonmember.
    /// </returns>
    public string? Role(UserId user) => Members.FirstOrDefault(m => m.UserId == user)?.Role;

    /// <summary>
    /// Changes or removes an assignment without losing the last administrator.
    /// </summary>
    /// <param name="user">
    /// Account.
    /// </param>
    /// <param name="role">
    /// New role or null to remove.
    /// </param>
    /// <param name="expected">
    /// Version read by the caller.
    /// </param>
    /// <returns>
    /// Changed roster.
    /// </returns>
    public Project Assign(UserId user, string? role, long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (Archived)
            throw new Rejection("archived");
        var roster = Members.Where(m => m.UserId != user).ToImmutableArray();
        var members = role == null ? roster : roster.Add(new Member(user, role));
        return new(Id, Slug, Name, false, Revision + 1, members, AnonymousViewer);
    }

    /// <summary>
    /// Changes public visibility without creating a membership.
    /// </summary>
    /// <param name="enabled">
    /// Whether published content should be public.
    /// </param>
    /// <param name="expected">
    /// Revision seen by the administrator.
    /// </param>
    /// <returns>
    /// Updated project with a new revision.
    /// </returns>
    public Project SetAnonymousViewer(bool enabled, long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (Archived)
            throw new Rejection("archived");
        return new(Id, Slug, Name, false, Revision + 1, Members, enabled);
    }

    /// <summary>
    /// Renames, archives or restores this project.
    /// </summary>
    /// <param name="name">
    /// New display name.
    /// </param>
    /// <param name="archived">
    /// Desired state.
    /// </param>
    /// <param name="expected">
    /// Original version.
    /// </param>
    /// <returns>
    /// Updated project.
    /// </returns>
    public Project Configure(string name, bool archived, long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (Archived && archived)
            throw new Rejection("archived");
        return new(Id, Slug, name, archived, Revision + 1, Members, AnonymousViewer);
    }
}

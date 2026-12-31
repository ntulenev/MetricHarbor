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
    /// <param name="publicAddress">
    /// Current visitor address, if the project is shared.
    /// </param>
    public Project(ProjectId id, ProjectSlug slug, string name, bool archived, long revision,
        ImmutableArray<Member> members, bool anonymousViewer = false, ProjectId? publicAddress = null)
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
        PublicAddress = AnonymousViewer ? publicAddress ?? throw new Rejection("invalid_request") : null;
    }

    /// <summary>
    /// Visitor address for this sharing period.
    /// </summary>
    public ProjectId? PublicAddress
    {
        get;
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
        return new(Id, Slug, Name, false, Revision + 1, members, AnonymousViewer, PublicAddress);
    }

    /// <summary>
    /// Checks the exact active publications before sharing or rotating the visitor address.
    /// </summary>
    /// <param name="selection">
    /// Requested selection and address rotation.
    /// </param>
    /// <param name="current">
    /// Live publications loaded under the same project lock.
    /// </param>
    /// <param name="expected">
    /// Version reviewed by the administrator.
    /// </param>
    /// <returns>
    /// Updated sharing state.
    /// </returns>
    public Project Approve(PublicSelection selection, IReadOnlyList<Dashboard> current, long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (Archived)
            throw new Rejection("archived");
        var pins = selection.Publications;
        if (pins.IsDefault || pins.Length > MAX_APPROVALS ||
            pins.Any(p => p?.Dashboard == null || p.Revision < 1) ||
            pins.Select(p => p.Dashboard).Distinct().Count() != pins.Length)
            throw new Rejection("invalid_request");
        if (pins.IsEmpty)
            return Withdraw(expected);
        foreach (var pin in pins)
        {
            var board = current.SingleOrDefault(b => b.Id == pin.Dashboard && b.ProjectId == Id &&
                b.PublishedAt != null) ?? throw new Rejection("not_found");
            Models.Revision.Check(pin.Revision, board.Revision);
        }
        var address = selection.Rotate || PublicAddress == null ? new ProjectId(Guid.NewGuid()) :
            PublicAddress;
        return new(Id, Slug, Name, false, Revision + 1, Members, true, address);
    }

    /// <summary>
    /// Immediately retires the current visitor address.
    /// </summary>
    /// <param name="expected">
    /// Current project revision.
    /// </param>
    /// <returns>
    /// A private project.
    /// </returns>
    public Project Withdraw(long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (Archived)
            throw new Rejection("archived");
        return new(Id, Slug, Name, false, Revision + 1, Members);
    }

    /// <summary>
    /// Replaces an administrator atomically without changing any other assignment.
    /// </summary>
    /// <param name="outgoing">
    /// Administrator leaving the project.
    /// </param>
    /// <param name="replacement">
    /// Active administrator taking over.
    /// </param>
    /// <param name="expected">
    /// Revision the portal operator reviewed.
    /// </param>
    /// <returns>
    /// Updated roster.
    /// </returns>
    public Project Handover(UserId outgoing, UserId replacement, long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (Archived)
            throw new Rejection("archived");
        if (Role(outgoing) != "admin" || outgoing == replacement)
            throw new Rejection("invalid_members");
        var retained = Members.Where(m => m.UserId != outgoing && m.UserId != replacement);
        return new(Id, Slug, Name, false, Revision + 1,
            [.. retained, new Member(replacement, "admin")], AnonymousViewer, PublicAddress);
    }

    /// <summary>
    /// Removes a suspended administrator even in an archive while protecting the last one.
    /// </summary>
    /// <param name="user">
    /// Account under global suspension.
    /// </param>
    /// <returns>
    /// Project with the administrator removed.
    /// </returns>
    public Project SuspendAdministrator(UserId user)
    {
        if (Role(user) != "admin")
            throw new Rejection("invalid_members");
        return new(Id, Slug, Name, Archived, Revision + 1, [.. Members.Where(m => m.UserId != user)],
            AnonymousViewer, PublicAddress);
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
        return new(Id, Slug, name, archived, Revision + 1, Members, AnonymousViewer, PublicAddress);
    }

    private const int MAX_APPROVALS = 200;
}

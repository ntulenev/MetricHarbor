using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Limits machine assistance to the definitions covered by an authoring grant.
/// </summary>
public sealed class Proposals : IProposals
{
    /// <summary>
    /// Coordinates project access and proposal persistence.
    /// </summary>
    /// <param name="work">
    /// Transaction boundary.
    /// </param>
    /// <param name="access">
    /// Project authorization.
    /// </param>
    /// <param name="catalog">
    /// Published metric definitions.
    /// </param>
    /// <param name="store">
    /// Proposal storage.
    /// </param>
    /// <param name="registry">
    /// Audit history.
    /// </param>
    /// <param name="clock">
    /// UTC clock.
    /// </param>
    /// <param name="grants">
    /// Current authoring permissions.
    /// </param>
    /// <param name="preview">
    /// Live designer readings.
    /// </param>
    /// <param name="boards">
    /// Ordinary dashboard drafts.
    /// </param>
    public Proposals(IWork work, IAccess access, ICatalog catalog, IProposalStore store,
        IRegistry registry, IClock clock, IGrantStore grants, IDraftPreview preview, IBoardStore boards)
    {
        _work = work;
        _access = access;
        _catalog = catalog;
        _store = store;
        _registry = registry;
        _clock = clock;
        _grants = grants;
        _preview = preview;
        _boards = boards;
    }

    /// <inheritdoc/>
    public Task<MetricDefinition[]> MetricsAsync(Actor actor, ProjectId project, int cursor, int limit,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorAsync(actor, project, false);
        return await _catalog.ListAsync(project, true, offset: cursor, limit: limit,
            allowed: scope.Allowed!.Value);
    }, false, token);

    /// <inheritdoc/>
    public Task<(Dashboard Design, string State)> ProposeAsync(Actor actor, ProjectId project,
        ProposalId? id, ProposalDefinition input, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await AuthorAsync(actor, project, id != null);
        var grant = new IntegrationId(Guid.Parse(scope.Actor));
        if (id != null && await _store.FindAsync(project, id) is { } stored)
        {
            stored.RequireReplay(grant, input);
            return (stored.Candidate, stored.State);
        }
        var bindings = await _store.ResolveAsync(project, input, scope.Allowed!.Value);
        var design = input.Build(project, bindings.Select(b => b.Metric).ToArray());
        if (id == null)
            return (design, "validated");
        var proposal = new DashboardProposal(id, grant, actor.Subject, _clock.Now, input, design,
            [.. bindings.Select(b => b.Source)], 1, "pending");
        await _store.InsertAsync(proposal);
        await _registry.AuditAsync(project, scope.Actor, "proposal.submit", id.ToString(), "ok",
            scope.Channel);
        return (design, proposal.State);
    }, false, token);

    /// <inheritdoc/>
    public Task<ProposalSummary[]> ListAsync(Actor actor, ProjectId project, int cursor, int limit,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        await EditorAsync(actor, project, false);
        return await _store.ListAsync(project, cursor, limit);
    }, false, token);

    /// <inheritdoc/>
    public Task<ProposalPreview> ReviewAsync(Actor actor, ProjectId project, ProposalId id, long expected,
        CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await EditorAsync(actor, project, true);
        var proposal = await FindAsync(project, id, expected);
        var bindings = await CurrentAsync(project, proposal);
        var metrics = bindings.Select(b => b.Metric).ToArray();
        proposal.Candidate.RequireBindings(metrics, true);
        var reviewed = proposal.Reviewed(expected, new(Guid.Parse(scope.Actor)), _clock.Now,
            scope.Project.Revision, [.. bindings.Select(b => b.Source)]);
        var readings = await _preview.PreviewAsync(reviewed.Candidate, metrics);
        await RecordAsync(scope, reviewed, "proposal.review");
        return new ProposalPreview(reviewed, scope.Project.AnonymousViewer, [.. metrics], readings);
    }, false, token);

    /// <inheritdoc/>
    public Task<ProposalSummary> DecideAsync(Actor actor, ProjectId project, ProposalId id, long expected,
        ProposalDecision decision, CancellationToken token) => _work.RunAsync(async () =>
    {
        var scope = await EditorAsync(actor, project, true);
        var proposal = await FindAsync(project, id, expected);
        var adopt = decision.Action == "adopt";
        var bindings = adopt ? await CurrentAsync(project, proposal) : [];
        var closed = proposal.Decide(expected, new(Guid.Parse(scope.Actor)), _clock.Now,
            scope.Project.Revision, [.. bindings.Select(b => b.Source)], decision);
        if (adopt)
        {
            closed.Candidate.RequireBindings(bindings.Select(b => b.Metric).ToArray(), true);
            await _boards.SaveAsync(closed.Candidate);
            await _registry.AuditAsync(project, scope.Actor, "dashboard.adopt",
                closed.Candidate.Id.ToString(), "ok", scope.Channel);
        }
        await RecordAsync(scope, closed, adopt ? "proposal.adopt" : "proposal.reject");
        return closed.Summarize();
    }, false, token);

    private async Task RecordAsync(Scope scope, DashboardProposal proposal, string action)
    {
        await _store.UpdateAsync(proposal);
        await _registry.AuditAsync(scope.Project.Id, scope.Actor, action, proposal.Id.ToString(), "ok",
            scope.Channel);
    }

    private async Task<DashboardProposal> FindAsync(ProjectId project, ProposalId id, long expected)
    {
        var proposal = await _store.FindAsync(project, id) ?? throw new Rejection("not_found");
        Revision.Check(expected, proposal.Revision);
        if (proposal.State != "pending")
            throw new Rejection("stale_revision");
        return proposal;
    }

    private async Task<(MetricDefinition Metric, ProposalSource Source)[]> CurrentAsync(
        ProjectId project, DashboardProposal proposal)
    {
        var grants = await _grants.ListAsync(project, activeSubject: proposal.Subject);
        var grant = grants.SingleOrDefault(g => g.Id == proposal.Grant && g.Profile == "author")
            ?? throw new Rejection("forbidden");
        grant.Validate(_clock.Now);
        return await _store.ResolveAsync(project, proposal.Input, grant.Datasets);
    }

    private async Task<Scope> EditorAsync(Actor actor, ProjectId project, bool write)
    {
        if (actor.Service || actor == Actor.Visitor || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, write, false);
        scope.Demand("admin editor");
        return scope;
    }

    private async Task<Scope> AuthorAsync(Actor actor, ProjectId project, bool write)
    {
        if (!actor.Service || actor.Channel != "author")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, write, false);
        scope.Demand("author");
        return scope;
    }

    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly ICatalog _catalog;
    private readonly IProposalStore _store;
    private readonly IRegistry _registry;
    private readonly IClock _clock;
    private readonly IGrantStore _grants;
    private readonly IDraftPreview _preview;
    private readonly IBoardStore _boards;
}

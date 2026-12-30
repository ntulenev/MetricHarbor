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
    public Proposals(IWork work, IAccess access, ICatalog catalog, IProposalStore store,
        IRegistry registry, IClock clock)
    {
        _work = work;
        _access = access;
        _catalog = catalog;
        _store = store;
        _registry = registry;
        _clock = clock;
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
}

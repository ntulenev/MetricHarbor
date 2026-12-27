using MetricHarbor.Abstractions;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Authorizes requests against current membership inside a transaction.
/// </summary>
public sealed class Access : IAccess
{
    /// <summary>
    /// Connects the access dependencies.
    /// </summary>
    /// <param name="registry">
    /// Registry dependency.
    /// </param>
    /// <param name="bootstrap">
    /// Bootstrap dependency.
    /// </param>
    public Access(IRegistry registry,IBootstrap bootstrap)
    {
        _registry=registry;
        _bootstrap=bootstrap;
    }

    /// <inheritdoc/>
    public Task<Account> AccountAsync(Actor actor)
    =>_registry.IdentifyAsync(actor,_bootstrap.Matches(actor));

    /// <inheritdoc/>
    public async Task<Scope> EnterAsync(Actor actor,ProjectId project,bool write,bool management)
    {
        var account=await AccountAsync(actor);
        var state=await _registry.LoadAsync(project,write);
        var role=state.Role(account.Id);
        if(management && account.Portal)role="portal";
        if(role==null)throw new Rejection("not_found");
        if(state.Archived && role!="portal" && write)throw new Rejection("archived");
        return new(state,role,account.Id.ToString(),actor.Channel);
    }

    private readonly IRegistry _registry;
    private readonly IBootstrap _bootstrap;
}

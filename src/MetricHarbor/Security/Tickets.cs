using MetricHarbor.Models;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.Caching.Memory;

namespace MetricHarbor;

/// <summary>
/// Keeps sign-in tickets on the server for the lifetime of the session.
/// </summary>
internal sealed class Tickets : ITicketStore
{
    /// <summary>
    /// Connects the ticket cache.
    /// </summary>
    /// <param name="cache">
    /// Server-side memory cache.
    /// </param>
    public Tickets(IMemoryCache cache)
    {
        _cache = cache;
    }
    /// <inheritdoc/>
    public async Task<string> StoreAsync(AuthenticationTicket ticket)
    {
        var key = Guid.NewGuid().ToString();
        await RenewAsync(key, ticket);
        return key;
    }
    /// <inheritdoc/>
    public Task RenewAsync(string key, AuthenticationTicket ticket)
    {
        _cache.Set(key, ticket, ticket.Properties.ExpiresUtc ?? DateTimeOffset.UtcNow.AddHours(1));
        return Task.CompletedTask;
    }
    /// <inheritdoc/>
    public Task<AuthenticationTicket?> RetrieveAsync(string key) =>
        Task.FromResult(_cache.Get<AuthenticationTicket>(key));
    /// <inheritdoc/>
    public Task RemoveAsync(string key)
    {
        _cache.Remove(key);
        return Task.CompletedTask;
    }
    private readonly IMemoryCache _cache;
}

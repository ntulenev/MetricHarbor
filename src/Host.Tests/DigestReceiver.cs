using System.Net;
using System.Text.Json;

namespace MetricHarbor.Host.Tests;

internal sealed class DigestReceiver : HttpMessageHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,
        CancellationToken token)
    {
        Assert.Equal(HttpMethod.Post, request.Method);
        Assert.Equal("https://example.invalid/inbox", request.RequestUri!.AbsoluteUri);
        using var json = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(token));
        var events = json.RootElement.GetProperty("events");
        Assert.Equal(2, events.GetArrayLength());
        Assert.Equal("123", events[0].GetProperty("id").GetString());
        Assert.Equal("recovered", events[1].GetProperty("kind").GetString());
        Assert.False(events[1].TryGetProperty("comment", out _));
        return new HttpResponseMessage(HttpStatusCode.NoContent);
    }
}

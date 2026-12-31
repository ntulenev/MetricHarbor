using MetricHarbor.Models;

using Microsoft.Extensions.Options;

namespace MetricHarbor.Host.Tests;

public sealed class AlertDeliveryTests
{
    [Fact]
    public async Task DigestUsesOnlyApprovedRoutesAndStripsOperatorContextAsync()
    {
        var route = new AlertDestination { Project = Guid.NewGuid(), Alias = "operations" };
        var settings = new AlertOptions { Routes = [route] };
        route.Webhook = "http://example.invalid/inbox";
        Assert.False(settings.Valid());
        route.Webhook = "https://example.invalid/inbox";
        Assert.True(settings.Valid());
        using var http = new HttpClient(new DigestReceiver());
        var sender = new AlertDelivery(Options.Create(settings), http);
        var project = new ProjectId(route.Project);
        var notice = new AlertNotice(123, new MetricKey("visits"), 1, "warning", "raised",
            new DateOnly(2028, 2, 29));
        var batch = new AlertBatch(project, route.Alias, 2, DateTime.UtcNow,
            [notice, notice with { Sequence = 124, Kind = "recovered" }]);
        await sender.SendAsync(batch, default);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            sender.SendAsync(batch with
            {
                Project = new ProjectId(Guid.NewGuid())
            }, default));
        route.Webhook = "";
        route.Email = "team@example.invalid";
        Assert.False(settings.Valid());
        settings.SmtpHost = "smtp.example.invalid";
        settings.Sender = "portal@example.invalid";
        Assert.True(settings.Valid());
    }
}

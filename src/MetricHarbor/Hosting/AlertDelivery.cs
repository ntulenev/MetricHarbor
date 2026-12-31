using System.Net;
using System.Net.Mail;

using MetricHarbor.Abstractions;
using MetricHarbor.Models;

using Microsoft.Extensions.Options;

namespace MetricHarbor;

/// <summary>
/// Delivers bounded digests to fixed destinations only.
/// </summary>
public sealed class AlertDelivery : IAlertDelivery
{
    /// <summary>
    /// Receives validated destinations and a redirect free HTTP client.
    /// </summary>
    /// <param name="settings">
    /// Host settings.
    /// </param>
    /// <param name="http">
    /// Dedicated HTTP transport.
    /// </param>
    public AlertDelivery(IOptions<AlertOptions> settings, HttpClient http)
    {
        _settings = settings.Value;
        _http = http;
    }

    /// <inheritdoc/>
    public IReadOnlyList<AlertRoute> Routes() =>
        _settings.Routes.Select(x =>
            new AlertRoute(new ProjectId(x.Project), x.Alias,
                x.Email.Length > 0 ? "email" : "webhook")).ToArray();

    /// <inheritdoc/>
    public async Task SendAsync(AlertBatch batch, CancellationToken token)
    {
        var route = _settings.Routes.Single(x => x.Project == batch.Project.Value && x.Alias == batch.Alias);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromSeconds(TIMEOUT_SECONDS));
        if (route.Email.Length != 0)
        {
            using var smtp = new SmtpClient(_settings.SmtpHost, _settings.SmtpPort) { EnableSsl = true };
            if (_settings.Username.Length > 0)
                smtp.Credentials = new NetworkCredential(_settings.Username, _settings.Password);
            var lines = batch.Notices.Select(n =>
                $"#{n.Sequence} {n.Day:yyyy-MM-dd} {n.Key} v{n.Version} {n.Severity} {n.Kind}");
            using var message = new MailMessage(_settings.Sender, route.Email,
                $"MetricHarbor · {route.Alias} · {batch.Notices.Length} updates",
                string.Join(Environment.NewLine, lines));
            await smtp.SendMailAsync(message, timeout.Token);
            return;
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, route.Webhook)
        {
            Content = JsonContent.Create(new
            {
                Project = batch.Project.Value,
                Events = batch.Notices.Select(n => new
                {
                    Id = n.Sequence.ToString(System.Globalization.CultureInfo.InvariantCulture),
                    Metric = n.Key.Value,
                    n.Version,
                    n.Severity,
                    n.Kind,
                    n.Day
                })
            })
        };
        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead,
            timeout.Token);
        response.EnsureSuccessStatusCode();
    }

    private const int TIMEOUT_SECONDS = 15;
    private readonly AlertOptions _settings;
    private readonly HttpClient _http;
}

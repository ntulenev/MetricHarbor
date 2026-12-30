using System.Net.Mail;

namespace MetricHarbor;

/// <summary>
/// Approved project notification routes owned by the operator.
/// </summary>
public sealed class AlertOptions
{
    /// <summary>
    /// Checks route uniqueness, protocol, transport and project constraints.
    /// </summary>
    /// <returns>
    /// Whether the configuration can be used.
    /// </returns>
    public bool Valid() => Routes.Length <= MAX_ROUTES &&
        Routes.Select(x => (x.Project, x.Alias)).Distinct().Count() == Routes.Length &&
        Routes.All(x => x.Valid()) &&
        (!Routes.Any(x => x.Email.Length > 0) || MailAddress.TryCreate(Sender, out _) &&
            !string.IsNullOrWhiteSpace(SmtpHost) && SmtpPort is > 0 and <= MAX_PORT &&
            (Username.Length == 0) == (Password.Length == 0));

    /// <summary>
    /// Configured subscriptions available for explicit activation.
    /// </summary>
    public AlertDestination[] Routes { get; set; } = [];

    /// <summary>
    /// Outgoing SMTP server with STARTTLS.
    /// </summary>
    public string SmtpHost { get; set; } = "";

    /// <summary>
    /// Submission port.
    /// </summary>
    public int SmtpPort { get; set; } = DEFAULT_PORT;

    /// <summary>
    /// Optional authentication name.
    /// </summary>
    public string Username { get; set; } = "";

    /// <summary>
    /// Secret supplied by the deployment.
    /// </summary>
    public string Password { get; set; } = "";

    /// <summary>
    /// Digest sender mailbox.
    /// </summary>
    public string Sender { get; set; } = "";

    private const int MAX_ROUTES = 100;
    private const int MAX_PORT = 65535;
    private const int DEFAULT_PORT = 587;
}

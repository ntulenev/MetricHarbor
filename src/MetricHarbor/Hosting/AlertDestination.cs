using System.Net.Mail;

namespace MetricHarbor;

/// <summary>
/// Fixed per project delivery destination.
/// </summary>
public sealed class AlertDestination
{
    /// <summary>
    /// Accepts exactly one outbound destination.
    /// </summary>
    /// <returns>
    /// Whether the target is valid.
    /// </returns>
    public bool Valid() => Project != Guid.Empty && Alias.Length is > 0 and <= MAX_ALIAS &&
        Alias.All(c => char.IsAsciiLetterOrDigit(c) || c == '-') &&
        (Webhook.Length == 0 ? MailAddress.TryCreate(Email, out _) :
            Email.Length == 0 && Uri.TryCreate(Webhook, UriKind.Absolute, out var url) &&
            url.Scheme == Uri.UriSchemeHttps && url.UserInfo.Length == 0 && url.Fragment.Length == 0);

    /// <summary>
    /// Project allowed to use this route.
    /// </summary>
    public Guid Project
    {
        get; set;
    }

    /// <summary>
    /// Nonsecret identifier shown to project administrators.
    /// </summary>
    public string Alias { get; set; } = "";

    /// <summary>
    /// Single approved mailbox.
    /// </summary>
    public string Email { get; set; } = "";

    /// <summary>
    /// Operator supplied HTTPS endpoint.
    /// </summary>
    public string Webhook { get; set; } = "";

    private const int MAX_ALIAS = 48;
}

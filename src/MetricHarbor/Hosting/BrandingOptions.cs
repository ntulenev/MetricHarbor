namespace MetricHarbor;

/// <summary>
/// Public identity shared by the sign-in page and every workspace in this installation.
/// </summary>
public sealed class BrandingOptions
{
    /// <summary>
    /// Optional company name displayed above the product name. Blank keeps the default logo.
    /// </summary>
    public string CompanyName { get; set; } = string.Empty;
}

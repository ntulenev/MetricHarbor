namespace MetricHarbor.Models;

/// <summary>
/// Identifies a published reading and the restrictions that survive navigation from a comparison.
/// </summary>
/// <param name="Page">
/// Page containing this metric version.
/// </param>
/// <param name="Title">
/// Label of the matching widget.
/// </param>
/// <param name="FixedPeriod">
/// Whether widget dates override the dashboard selection.
/// </param>
/// <param name="WholeMonths">
/// Whether the widget extends the period to calendar boundaries.
/// </param>
/// <param name="Filtered">
/// Whether a local condition narrows the displayed values.
/// </param>
public sealed record PortfolioSource(PageId Page, string Title, bool FixedPeriod, bool WholeMonths,
    bool Filtered)
{
    /// <summary>
    /// Prefers a matching reading that honors the selected dates and has no local condition.
    /// </summary>
    /// <param name="design">
    /// Visible published dashboard.
    /// </param>
    /// <param name="metric">
    /// Authorized metric version.
    /// </param>
    /// <returns>
    /// The closest source in page order.
    /// </returns>
    public static PortfolioSource Locate(Design design, MetricDefinition metric) =>
        (from page in design.Pages
         from section in page.Sections
         from widget in section.Widgets
         from reading in widget.Readings()
         where reading.MetricId == metric.Id && reading.MetricVersion == metric.Version
         orderby reading.From != null, reading.WholeMonths, reading.LocalField != null
         select new PortfolioSource(page.Id, widget.Title, reading.From != null,
             reading.WholeMonths, reading.LocalField != null)).FirstOrDefault() ??
        throw new Rejection("not_found");
}

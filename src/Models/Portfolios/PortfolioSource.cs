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
    /// Whether this widget selects weekdays or excludes calendar dates.
    /// </summary>
    public bool CustomCalendar
    {
        get; init;
    }

    /// <summary>
    /// Published time transformation or prior-period comparison, if any.
    /// </summary>
    public string? Analysis
    {
        get; init;
    }

    /// <summary>
    /// Label to select in a tabbed chart.
    /// </summary>
    public string? Tab
    {
        get; init;
    }

    /// <summary>
    /// Section visibility control needed to find this reading.
    /// </summary>
    public string? Visibility
    {
        get; init;
    }

    /// <summary>
    /// Planning year to select for a year-specific section.
    /// </summary>
    public int? Year
    {
        get; init;
    }

    /// <summary>
    /// Whether the widget shows separate dimension values instead of an overall reading.
    /// </summary>
    public bool Grouped
    {
        get; init;
    }

    /// <summary>
    /// Prefers an unrestricted base reading, visible without additional navigation.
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
         let calendar = reading.Analysis is { Weekdays: not null } or { Holidays.Length: > 0 }
         let modified = reading.From != null || reading.WholeMonths || reading.LocalField != null ||
             calendar || reading.Analysis?.Mode != null
         let tab = section.Panel?.Mode == null ? widget.Tab : null
         let hidden = section.Visibility != null || section.Year != null ||
             tab != null && tab != section.Panel?.DefaultTab
         orderby modified, hidden, reading.GroupBy != null, reading.Interval != "total",
             reading.From != null, reading.WholeMonths, reading.LocalField != null
         select new PortfolioSource(page.Id, widget.Title, reading.From != null,
             reading.WholeMonths, reading.LocalField != null)
         {
             CustomCalendar = calendar,
             Analysis = reading.Analysis?.Mode,
             Tab = tab,
             Visibility = section.Visibility,
             Year = section.Year,
             Grouped = reading.GroupBy != null
         }).FirstOrDefault() ??
        throw new Rejection("not_found");
}

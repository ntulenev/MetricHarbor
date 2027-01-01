namespace MetricHarbor.Models;

/// <summary>
/// Freezes display settings independently of future publications, with no live actions or raw records.
/// </summary>
/// <param name="SectionIndex">
/// Zero-based position in the captured page, independent of the section name.
/// </param>
/// <param name="SectionName">
/// Published section heading at capture time.
/// </param>
/// <param name="Collapsed">
/// Whether the section initially opens collapsed.
/// </param>
/// <param name="Compact">
/// Whether the page uses compact sizing.
/// </param>
/// <param name="Type">
/// Published aggregate visualization.
/// </param>
/// <param name="Color">
/// Optional series color.
/// </param>
/// <param name="Featured">
/// Whether to emphasize this reading.
/// </param>
/// <param name="Caption">
/// Optional explanation below the chart.
/// </param>
/// <param name="EmptyDisplay">
/// Published wording for missing data.
/// </param>
/// <param name="Tab">
/// Chart label within the panel, if any.
/// </param>
/// <param name="Panel">
/// Immutable tab or composite layout, without links or record identifiers.
/// </param>
public sealed record ReportPresentation(int SectionIndex, string SectionName, bool Collapsed,
    bool Compact, string Type, string? Color, bool Featured, string? Caption, string? EmptyDisplay,
    string? Tab, ChartPanel? Panel)
{
    /// <summary>
    /// Copies the presentation of a selected aggregate from its own published section.
    /// </summary>
    /// <param name="source">
    /// Validated dashboard page used for this capture.
    /// </param>
    /// <param name="widget">
    /// Widget selected for the reading.
    /// </param>
    /// <returns>
    /// Display metadata bound to the exact widget definition on this page.
    /// </returns>
    public static ReportPresentation From(DashboardPage source, Widget widget)
    {
        for (var index = 0; index < source.Sections.Length; index++)
        {
            var section = source.Sections[index];
            if (section.Widgets.Contains(widget))
                return new(index, section.Name, section.Visibility == "collapsed", source.Compact,
                    widget.Type, widget.Color, widget.Featured, widget.Caption, widget.EmptyDisplay,
                    widget.Tab, widget.Tab == null ? null : section.Panel);
        }
        throw new Rejection("invalid_widget");
    }
}

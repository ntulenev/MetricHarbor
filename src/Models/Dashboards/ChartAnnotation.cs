namespace MetricHarbor.Models;

/// <summary>
/// Explains a local date, hour or inclusive date range on a time series.
/// </summary>
/// <param name="From">
/// First local date.
/// </param>
/// <param name="Through">
/// Last local date for a range.
/// </param>
/// <param name="Hour">
/// Optional local hour of a single point.
/// </param>
/// <param name="Group">
/// Exact series value when the note concerns one group.
/// </param>
/// <param name="Kind">
/// Release, incident, maintenance or general note.
/// </param>
/// <param name="Title">
/// Short event headline.
/// </param>
/// <param name="Text">
/// Plain text explanation.
/// </param>
/// <param name="Public">
/// Explicit permission for anonymous readers.
/// </param>
public sealed record ChartAnnotation(DateOnly From, DateOnly? Through, int? Hour, string? Group,
    string Kind, string Title, string Text, bool Public)
{
    /// <summary>
    /// Checks the event bounds and the parent chart binding.
    /// </summary>
    /// <param name="widget">
    /// Chart carrying the event.
    /// </param>
    public void Validate(Widget widget)
    {
        if (widget.Type is not ("line" or "bar" or "stackedBar" or "heatmap" or "dualAxis") ||
            widget.Interval is not ("day" or "week" or "month" or "hour") ||
            Kind is not ("release" or "incident" or "maintenance" or "note") ||
            From == DateOnly.MinValue || Through < From ||
            Hour != null && (Hour is < 0 or >= HOURS_PER_DAY || Through != null ||
                widget.Interval != "hour") ||
            Group != null && (widget.GroupBy == null || Group.Length > GROUP_LIMIT ||
                Group.Contains('\0')) ||
            string.IsNullOrWhiteSpace(Text) || Text.Length > TEXT_LIMIT || Text.Contains('\0'))
            throw new Rejection("invalid_widget");
        Label.Require(Title);
    }

    private const int HOURS_PER_DAY = 24;
    private const int GROUP_LIMIT = 256;
    private const int TEXT_LIMIT = 600;
}

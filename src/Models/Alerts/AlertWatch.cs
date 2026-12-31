namespace MetricHarbor.Models;

/// <summary>
/// Versioned monitor with its current incident state.
/// </summary>
/// <param name="Metric">
/// Pinned metric identifier.
/// </param>
/// <param name="Key">
/// Stable code.
/// </param>
/// <param name="Version">
/// Pinned revision.
/// </param>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="Unit">
/// Measurement unit.
/// </param>
/// <param name="Rule">
/// Evaluation policy.
/// </param>
/// <param name="Revision">
/// Write revision.
/// </param>
/// <param name="Reading">
/// Latest evaluated day.
/// </param>
/// <param name="State">
/// Incident lifecycle stage.
/// </param>
/// <param name="Since">
/// First day of the current incident.
/// </param>
/// <param name="Assignee">
/// Assigned project member.
/// </param>
public sealed record AlertWatch(MetricId Metric, MetricKey Key, int Version, string Name, string Unit,
    AlertRule Rule, long Revision, AlertReading? Reading = null, string State = "waiting",
    DateOnly? Since = null, UserId? Assignee = null)
{
    /// <summary>
    /// Applies one daily evaluation without reopening a manually resolved day.
    /// </summary>
    /// <param name="reading">
    /// Daily evidence.
    /// </param>
    /// <returns>
    /// New immutable state.
    /// </returns>
    public AlertWatch Observe(AlertReading reading)
    {
        if (!Rule.Enabled || Reading?.Day > reading.Day)
            return this;
        if (State == "resolved" && Reading?.Day == reading.Day)
            return Reading == reading ? this : this with
            {
                Reading = reading,
                Revision = Revision + 1
            };
        var active = reading.Active(Rule, Since.HasValue);
        var state = active ? Since.HasValue ? State : "open" :
            !reading.Violation.HasValue ? "unknown" : reading.Violation.Value ? "pending" : "healthy";
        var next = this with
        {
            State = state,
            Reading = reading,
            Since = active ? Since ?? reading.Day : null,
            Assignee = active ? Assignee : null
        };
        return next == this ? this : next with
        {
            Revision = Revision + 1
        };
    }

    /// <summary>
    /// Enforces transitions on an open incident.
    /// </summary>
    /// <param name="input">
    /// Requested change.
    /// </param>
    /// <returns>
    /// Updated incident.
    /// </returns>
    public AlertWatch Change(AlertAction input)
    {
        if (!Since.HasValue || input.Action != "assign" && input.Assignee != null ||
            input.Action is not ("comment" or "resolve") && input.Comment != null)
            throw new Rejection("invalid_request");
        var next = input.Action switch
        {
            "acknowledge" when State == "open" => this with { State = "acknowledged" },
            "assign" when input.Assignee != Assignee => this with { Assignee = input.Assignee },
            "comment" when Valid(input.Comment) => this,
            "resolve" when Valid(input.Comment) => this with
            {
                State = "resolved",
                Since = null,
                Assignee = null
            },
            _ => throw new Rejection("invalid_request")
        };
        return next with
        {
            Revision = Revision + 1
        };
    }

    private static bool Valid(string? note) => !string.IsNullOrWhiteSpace(note)
        && note.Length <= MAX_NOTE && !note.Contains('\0');

    private const int MAX_NOTE = 1000;
}

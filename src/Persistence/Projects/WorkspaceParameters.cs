using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Maps validated operations to the transactional workspace functions.
/// </summary>
internal static class WorkspaceParameters
{
    /// <summary>
    /// Preserves the stored parameter names and the reviewed dataset timestamps.
    /// </summary>
    /// <param name="input">
    /// Validated operation payload.
    /// </param>
    /// <returns>
    /// Canonical database arguments for the selected operation.
    /// </returns>
    internal static string Encode(WorkspaceInput? input)
    {
        static object?[] State(SourceStamp s)
        {
            return [s.Revision, s.Changed, s.Imported];
        }

        object data = input switch
        {
            null => new { },
            PanelPage o => new { o.Offset, o.Impact, dataset = o.Dataset?.Value },
            BackupOperator o => new { id = o.Id.Value },
            BackupOrder o => new { id = o.Id.Value, o.Slug, o.Name },
            BackupSchedule o => new { o.Days },
            DashboardSelection o => new { dashboard = o.Dashboard?.Value, o.Before },
            FieldRename o => new { dataset = o.Dataset.Value, o.Revision, field = o.Field.Value, o.Label },
            GrantSelection o => new { grants = o.Grants.Select(g => new { id = g.Id.Value, g.Revision }) },
            DeliveryExpectation o => new
            {
                dataset = o.Dataset.Value,
                owner = o.Owner?.Value,
                o.Hours,
                expected = o.Expected is { } state ? new
                {
                    owner = state.Owner?.Value,
                    state.Hours
                } : null
            },
            JobTransition o => new { job = o.Job.Value, o.Reason },
            RowSearch o => new
            {
                dataset = o.Dataset.Value,
                o.Date,
                batch = o.Batch?.Value,
                row = o.Row?.Value,
                cursor = o.Cursor?.Value,
                o.Term,
                o.Dimension,
                o.Offset
            },
            UndoOrder o => new { dataset = o.Dataset.Value, correction = o.Correction.Value, o.Reason },
            CorrectionOrder o => new
            {
                dataset = o.Dataset.Value,
                o.Field,
                o.Reason,
                stamp = State(o.Stamp),
                changes = o.Changes.Select(c => new { id = c.Id.Value, c.Revision, c.Value })
            },
            DeliveryRows o => new
            {
                target = o.Target.Value,
                job = o.Job?.Value,
                schema = o.Schema,
                rows = o.Rows.Select(r => new { at = r.ObservedAt, key = r.RowKey, data = r.Values })
            },
            DeliveryPlan o => new
            {
                target = o.Target.Value,
                o.Schema,
                source = o.Source?.Value,
                backup = o.Backup?.Value,
                repair = o.Repair?.Value,
                o.ReviewedSchema,
                stamp = State(o.Stamp),
                o.Count,
                o.File,
                o.Chunks
            },
            DeliverySettings o => new { target = o.Target.Value, o.Schema, o.Mapping },
            _ => throw new Rejection("invalid_request")
        };
        return JsonSerializer.Serialize(data,
            input is DeliveryRows ? JsonSerializerOptions.Default : _options);
    }

    private static readonly JsonSerializerOptions _options = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull
    };
}

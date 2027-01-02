using System.Collections.Immutable;
using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Converts v1 workspace inputs into operation-specific domain commands.
/// </summary>
public static class WorkspaceReader
{
    /// <summary>
    /// Parses one command, accepting form-encoded numbers as well as native numbers.
    /// </summary>
    /// <param name="action">
    /// Registered workspace operation.
    /// </param>
    /// <param name="request">
    /// Retry identity supplied by the caller.
    /// </param>
    /// <param name="body">
    /// Request object from the HTTP boundary.
    /// </param>
    /// <returns>
    /// Parsed command ready for authorization.
    /// </returns>
    public static WorkspaceCommand Parse(string action, Guid request, JsonElement body)
    {
        try
        {
            if (body.ValueKind != JsonValueKind.Object)
                throw Invalid();
            return new(action, new(request), Read(action, request, body));
        }
        catch (Exception e) when (e is KeyNotFoundException or InvalidOperationException or
            FormatException or OverflowException or JsonException or ArgumentException)
        {
            throw Invalid();
        }
    }

    private static WorkspaceInput? Read(string action, Guid request, JsonElement body)
    {
        string? Value(string key)
        {
            return body.TryGetProperty(key, out var item) ? item.GetString() : null;
        }

        string Required(string key)
        {
            return Value(key) ?? throw Invalid();
        }

        Guid Id(string key)
        {
            return Guid.Parse(Required(key));
        }

        Guid? Optional(string key)
        {
            return Value(key) is { Length: > 0 } text ? Guid.Parse(text) : null;
        }

        int Integer(string key)
        {
            return int.Parse(body.GetProperty(key).ToString(),
                    System.Globalization.CultureInfo.InvariantCulture);
        }

        DatasetId Dataset()
        {
            return new(Id("dataset"));
        }

        DatasetId Target()
        {
            return new(Id("target"));
        }

        DeliveryExpectationSnapshot? ExpectedDelivery()
        {
            if (!body.TryGetProperty("expected", out var state))
                return null;
            UserId? assignee = state.TryGetProperty("owner", out var prior) &&
                prior.ValueKind != JsonValueKind.Null ? new(prior.GetGuid()) : null;
            return new(assignee, state.GetProperty("hours").GetInt32());
        }

        SourceStamp Stamp()
        {
            var stamp = body.GetProperty("stamp");
            if (stamp.GetArrayLength() != 3)
                throw Invalid();
            return new(stamp[0].GetInt64(), stamp[1].GetString(), stamp[2].GetString());
        }

        return action switch
        {
            "backup" => null,
            "configuration" or "history" => new DashboardSelection(
                Optional("dashboard") is { } dashboard ? new(dashboard) : null,
                body.TryGetProperty("before", out var before) ? before.GetInt64() : null),
            "grant-backup" or "revoke-backup" => new BackupOperator(new(Id("id"))),
            "cancel" or "verify" or "recover" or "retry" or "expire" =>
                new BackupOrder(new(Id("id")), Value("slug"), Value("name")),
            "schedule" => new BackupSchedule(Integer("days")),
            "inspect" or "stage" => new DeliveryChunk(Target(),
                action == "stage" ? new(Id("job")) : null,
                new BatchInput(request, Integer("schema"), [.. body.GetProperty("rows").EnumerateArray()])
                    .Parse(), action == "inspect" && body.TryGetProperty("collect", out var collect) &&
                    collect.GetBoolean()),
            "template" => new DeliverySettings(Target(), Integer("schema"),
                body.GetProperty("mapping").EnumerateObject().ToImmutableDictionary(x => x.Name,
                    x => x.Value.GetString() ?? throw Invalid())),
            "begin-file" or "begin-migration" => new DeliveryPlan(Target(), Integer("schema"),
                Optional("source") is { } source ? new(source) : null,
                Optional("backup") is { } backup ? new(backup) : null, Stamp(), Integer("count"),
                Value("file"), [.. body.GetProperty("chunks").EnumerateArray().Select(c =>
                    c.GetString() ?? throw Invalid())])
            {
                Repair = Optional("repair") is { } repair ? new(repair) : null,
                ReviewedSchema = body.TryGetProperty("reviewedSchema", out _)
                    ? Integer("reviewedSchema") : null
            },
            "compare" or "cutover" or "rollback" or "apply-file" or "abandon" or "pause-upload" or
                "resume-upload" or "cancel-upload" or "takeover" =>
                new JobTransition(new(Id("job")), Value("reason")),
            "expect" => new DeliveryExpectation(Dataset(),
                Optional("owner") is { } owner ? new(owner) : null, Integer("hours"))
            {
                Expected = ExpectedDelivery()
            },
            "label-field" => new FieldRename(Dataset(), body.GetProperty("revision").GetInt64(),
                new(Id("field")), Required("label")),
            "undo" => new UndoOrder(Dataset(), new(Id("correction")), Required("reason")),
            "correct" => new CorrectionOrder(Dataset(), Required("field"),
                [.. body.GetProperty("changes").EnumerateArray().Select(c => new CorrectionItem(
                    new(c.GetProperty("id").GetGuid()), c.GetProperty("revision").GetInt64(),
                    c.GetProperty("value").GetString() ?? throw Invalid()))], Stamp(), Required("reason")),
            "revoke-selected" => new GrantSelection([.. body.GetProperty("grants").EnumerateArray()
                .Select(g => new GrantRevision(new(g.GetProperty("id").GetGuid()),
                    g.GetProperty("revision").GetInt64()))]),
            "find-rows" => new RowSearch(Dataset(), Value("date"),
                Optional("batch") is { } batch ? new(batch) : null,
                Optional("row") is { } row ? new(row) : null, Value("term"), Value("dimension"),
                body.TryGetProperty("offset", out _) ? Integer("offset") : 0,
                Optional("cursor") is { } cursor ? new(cursor) : null),
            _ => throw Invalid()
        };
    }

    private static Rejection Invalid() => new("invalid_request");
}

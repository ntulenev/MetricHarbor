using System.Collections.Immutable;
using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Wire representation shared by the API and the ingestion tools.
/// </summary>
/// <param name="BatchId">
/// Idempotency key.
/// </param>
/// <param name="SchemaVersion">
/// Schema version.
/// </param>
/// <param name="Rows">
/// Flat JSON rows.
/// </param>
/// <param name="Mode">
/// Write mode.
/// </param>
public sealed record BatchInput(Guid BatchId, int SchemaVersion, JsonElement[] Rows, string Mode = "upsert")
{
    /// <summary>
    /// Converts primitives to normalized domain values.
    /// </summary>
    /// <returns>
    /// Typed delivery.
    /// </returns>
    public ImportBatch Parse()
    {
        if (Rows == null || SchemaVersion < 1)
            throw new Rejection("invalid_request");
        const int MAXIMUM_ROWS = 1000;
        if (Rows.Length > MAXIMUM_ROWS)
            throw new Rejection("too_large");
        return new(new(BatchId), SchemaVersion, Mode, [.. Rows.Select(ParseRow)]);
    }

    private static ImmutableDictionary<string, FieldValue> ParseRow(JsonElement row)
    {
        if (row.ValueKind != JsonValueKind.Object)
            throw new Rejection("invalid_request");
        var result = ImmutableDictionary.CreateBuilder<string, FieldValue>();
        foreach (var pair in row.EnumerateObject())
        {
            if (result.ContainsKey(pair.Name))
                throw new Rejection("invalid_request");
            var v = pair.Value;
            result.Add(pair.Name, v.ValueKind switch
            {
                JsonValueKind.String => new("text", v.GetString()!),
                JsonValueKind.Number when FieldValue.TryNumber(v.GetRawText(), out var number) =>
                    FieldValue.Number(number),
                JsonValueKind.True or JsonValueKind.False => new("boolean", v.GetRawText()),
                JsonValueKind.Null => new("null", ""),
                _ => new("invalid", v.GetRawText())
            });
        }
        return result.ToImmutable();
    }
}

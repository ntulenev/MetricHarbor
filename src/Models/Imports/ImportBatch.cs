using System.Collections.Immutable;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace MetricHarbor.Models;

/// <summary>
/// Immutable input for one atomic delivery.
/// </summary>
/// <param name="BatchId">
/// External idempotency key.
/// </param>
/// <param name="SchemaVersion">
/// Expected schema.
/// </param>
/// <param name="Mode">
/// Append or upsert.
/// </param>
/// <param name="Rows">
/// Rows in input order.
/// </param>
public sealed record ImportBatch(BatchId BatchId, int SchemaVersion, string Mode, ImmutableArray<ImmutableDictionary<string, FieldValue>> Rows)
{
    /// <summary>
    /// Computes an order-independent column encoding while preserving input row numbers.
    /// </summary>
    /// <returns>
    /// Stable content fingerprint.
    /// </returns>
    public string Fingerprint()
    {
        var input = new StringBuilder().Append(SchemaVersion).Append(':').Append(Mode);
        foreach (var row in Rows)
        {
            input.Append('|');
            foreach (var pair in row.OrderBy(x => x.Key, StringComparer.Ordinal))
                input.Append(new FieldValue("field", pair.Key).Encode()).Append(pair.Value.Encode());
        }
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(input.ToString())));
    }
    /// <summary>
    /// Checks every row and key before any observation is persisted.
    /// </summary>
    /// <param name="schema">
    /// Selected dataset schema.
    /// </param>
    /// <returns>
    /// Complete validated delivery.
    /// </returns>
    public ImmutableArray<Observation> Validate(Dataset schema)
    {
        if (schema.Archived || schema.Version != SchemaVersion)
            throw new Rejection("schema_conflict");
        if (BatchId == null || Rows.IsDefaultOrEmpty || Mode is not ("append" or "upsert"))
            throw new Rejection("invalid_request");
        const int MAX_BATCH_ROWS = 1000;
        if (Rows.Length > MAX_BATCH_ROWS)
            throw new Rejection("too_large");
        var seen = new HashSet<(DateTime, string)>();
        var output = ImmutableArray.CreateBuilder<Observation>();
        var zone = TimeZoneInfo.FindSystemTimeZoneById(schema.TimeZone);
        foreach (var row in Rows)
        {
            var n = output.Count + 1;
            if (!row.TryGetValue("observedAt", out var time) || time.Kind != "text" ||
               !DateTime.TryParseExact(time.Text, ["yyyy-MM-dd'T'HH:mm:ss'Z'", "yyyy-MM-dd'T'HH:mm:ss.FFFFFF'Z'"], CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var at)
               || schema.Grain == "day" && TimeZoneInfo.ConvertTimeFromUtc(at, zone).TimeOfDay != TimeSpan.Zero)
                throw new Rejection("invalid_field_type", n, "observedAt");
            var values = row.Remove("observedAt");
            foreach (var key in values.Keys)
                if (!schema.Fields.Any(f => f.Key.Value == key))
                    throw new Rejection("unknown_field", n, key);
            var tuple = new StringBuilder();
            foreach (var f in schema.Fields)
            {
                var key = f.Key.Value;
                if (!values.TryGetValue(key, out var cell) || cell.Kind == "null")
                {
                    if (f.Required)
                        throw new Rejection("required_field", n, key);
                    continue;
                }
                if (cell.Kind != (f.Type == "date" ? "text" : f.Type) || cell.Text.Contains('\0') ||
                    f.Type == "date" && !DateOnly.TryParseExact(cell.Text, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _) ||
                    f.Type == "number" && (!decimal.TryParse(cell.Text, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) || FieldValue.Number(number) != cell) ||
                    f.Type == "boolean" && cell.Text is not ("true" or "false"))
                    throw new Rejection("invalid_field_type", n, key);
                if (f.Allowed.Length > 0 && !f.Allowed.Contains(cell.Text))
                    throw new Rejection("not_allowed", n, key);
                if (f.KeyPart)
                    tuple.Append(cell.Encode());
            }
            var rowKey = tuple.ToString();
            const int MAX_INDEXED_KEY_BYTES = 1800;
            if (Encoding.UTF8.GetByteCount(rowKey) > MAX_INDEXED_KEY_BYTES)
                throw new Rejection("key_too_long", n);
            if (!seen.Add((at, rowKey)))
                throw new Rejection("duplicate_key", n);
            output.Add(new(new(Guid.NewGuid()), at, rowKey, values, 1));
        }
        return output.ToImmutable();
    }
}

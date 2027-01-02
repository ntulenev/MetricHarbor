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
public sealed record ImportBatch(BatchId BatchId, int SchemaVersion, string Mode,
    ImmutableArray<ImmutableDictionary<string, FieldValue>> Rows)
{
    /// <summary>
    /// Computes an order-independent column encoding while preserving input row numbers.
    /// </summary>
    /// <returns>
    /// Stable content fingerprint.
    /// </returns>
    public string Fingerprint() => Fingerprint(true);

    /// <summary>
    /// Routes a large automated replacement to a human instead of overwriting observations.
    /// </summary>
    /// <param name="changes">
    /// Existing keys with changed values in the transaction preview.
    /// </param>
    public void CheckWriterImpact(int changes)
    {
        if (Mode == "upsert" && changes > MAX_AUTOMATED_REPLACEMENTS)
            throw new Rejection("review_required");
    }

    /// <summary>
    /// Accepts the original spelling of a delivery recorded before UTC normalization.
    /// </summary>
    /// <param name="stored">
    /// Fingerprint on the original receipt.
    /// </param>
    /// <param name="current">
    /// Normalized fingerprint of this request.
    /// </param>
    /// <returns>
    /// Whether this submission reproduces the stored delivery.
    /// </returns>
    public bool Matches(string stored, string current) => stored == current || stored == Fingerprint(false);

    /// <summary>
    /// Computes the observed range only if all submitted times are valid.
    /// </summary>
    /// <returns>
    /// The inclusive endpoints or an unknown range.
    /// </returns>
    public (DateTime? Start, DateTime? End) Coverage()
    {
        DateTime? start = null;
        DateTime? end = null;
        foreach (var row in Rows)
        {
            if (!row.TryGetValue("observedAt", out var time) || !TryInstant(time, out var at))
                return (null, null);
            if (start == null || at < start)
                start = at;
            if (end == null || at > end)
                end = at;
        }
        return (start, end);
    }

    /// <summary>
    /// Enforces current timestamp syntax on validation while preserving historical write fingerprints.
    /// </summary>
    public void CheckReplayTimestamps()
    {
        for (var index = 0; index < Rows.Length; index++)
            if (!Rows[index].TryGetValue("observedAt", out var time) || !CurrentInstant(time, out _))
                throw new Rejection("invalid_field_type", index + 1, "observedAt");
    }

    private static bool CurrentInstant(FieldValue time, out DateTime at) =>
        TryInstant(time, out at) && !time.Text.EndsWith(EMPTY_UTC_FRACTION, StringComparison.Ordinal);

    private static bool TryInstant(FieldValue time, out DateTime at)
    {
        at = default;
        return time.Kind == "text" && DateTime.TryParseExact(time.Text,
            ["yyyy-MM-dd'T'HH:mm:ss'Z'", "yyyy-MM-dd'T'HH:mm:ss.FFFFFF'Z'"], CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out at);
    }

    private string Fingerprint(bool normalize)
    {
        var input = new StringBuilder().Append(SchemaVersion).Append(':').Append(Mode);
        foreach (var row in Rows)
        {
            input.Append('|');
            foreach (var pair in row.OrderBy(x => x.Key, StringComparer.Ordinal))
            {
                var value = pair.Value;
                if (normalize && pair.Key == "observedAt" && TryInstant(value, out var instant))
                    value = new("text", instant.ToString("yyyy-MM-dd'T'HH:mm:ss.FFFFFF'Z'",
                        CultureInfo.InvariantCulture));
                input.Append(new FieldValue("field", pair.Key).Encode()).Append(value.Encode());
            }
        }
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(input.ToString())));
    }
    /// <summary>
    /// Checks every row and key before any observation is persisted.
    /// </summary>
    /// <param name="schema">
    /// Selected dataset schema.
    /// </param>
    /// <param name="issues">
    /// Optional preview collector. Staging always fails on the first invalid row.
    /// </param>
    /// <returns>
    /// Complete validated delivery.
    /// </returns>
    public ImmutableArray<Observation> Validate(Dataset schema,
        ICollection<DeliveryIssue>? issues = null)
    {
        if (schema.Archived || schema.Version != SchemaVersion)
            throw new Rejection("schema_conflict");
        if (BatchId == null || Rows.IsDefaultOrEmpty || Mode is not ("append" or "upsert"))
            throw new Rejection("invalid_request");
        if (Rows.Length > MAX_BATCH_ROWS)
            throw new Rejection("too_large");
        var seen = new HashSet<(DateTime, string)>();
        var output = ImmutableArray.CreateBuilder<Observation>();
        var zone = TimeZoneInfo.FindSystemTimeZoneById(schema.TimeZone);
        var n = 0;
        foreach (var row in Rows)
        {
            n++;
            try
            {
                // Historical fingerprints still normalize the legacy empty fraction for replay.
                if (!row.TryGetValue("observedAt", out var time) || !CurrentInstant(time, out var at) ||
                    schema.Grain == "day" && TimeZoneInfo.ConvertTimeFromUtc(at,
                       zone).TimeOfDay != TimeSpan.Zero)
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
                        f.Type == "date" && !DateOnly.TryParseExact(cell.Text, "yyyy-MM-dd",
                            CultureInfo.InvariantCulture, DateTimeStyles.None, out _) ||
                        f.Type == "number" && (!FieldValue.TryNumber(cell.Text, out var number) ||
                            FieldValue.Number(number) != cell) ||
                        f.Type == "boolean" && cell.Text is not ("true" or "false"))
                        throw new Rejection("invalid_field_type", n, key);
                    if (!f.Allows(cell.Text))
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
            catch (Rejection failure) when (issues != null && failure.Row == n)
            {
                issues.Add(new(n, failure.Field, failure.Code));
            }
        }
        return output.ToImmutable();
    }

    /// <summary>
    /// Maximum number of observations accepted in a single delivery.
    /// </summary>
    public const int MAX_BATCH_ROWS = 1000;

    private const string EMPTY_UTC_FRACTION = ".Z";
    private const int MAX_AUTOMATED_REPLACEMENTS = 25;
}

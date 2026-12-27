using System.Text.Json;
using System.Text.Json.Serialization;

using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Maps one strongly typed code or identity to a JSON string.
/// </summary>
internal sealed class ScalarConverter<T> : JsonConverter<T> where T : class
{
    /// <summary>
    /// Supplies a constructor for this scalar.
    /// </summary>
    /// <param name="parse">
    /// Validated factory.
    /// </param>
    internal ScalarConverter(Func<string, T> parse)
    {
        _parse = parse;
    }
    /// <inheritdoc/>
    public override T Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
    {
        try
        {
            return _parse(reader.GetString() ?? throw new JsonException());
        }
        catch (FormatException) { throw new JsonException(); }
    }
    /// <inheritdoc/>
    public override void Write(Utf8JsonWriter writer, T value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.ToString());
    private readonly Func<string, T> _parse;
}

using System.Text.Json;
using System.Text.Json.Serialization;

using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Accepts only the bounded authoring contract, including nested layout fields.
/// </summary>
public static class ProposalReader
{
    /// <summary>
    /// Reads an assistant proposal without accepting designer-only properties.
    /// </summary>
    /// <param name="input">
    /// Proposal argument from the authoring endpoint.
    /// </param>
    /// <returns>
    /// A proposal for domain validation.
    /// </returns>
    public static ProposalDefinition Read(JsonElement input)
    {
        try
        {
            var options = new JsonSerializerOptions
            {
                PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
                UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
                MaxDepth = MAX_DEPTH
            };
            Wire.Configure(options);
            var definition = input.Deserialize<ProposalDefinition>(options) ??
                throw new Rejection("invalid_request");
            definition.Requirements();
            return definition;
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException or FormatException)
        {
            throw new Rejection("invalid_request");
        }
    }

    private const int MAX_DEPTH = 10;
}

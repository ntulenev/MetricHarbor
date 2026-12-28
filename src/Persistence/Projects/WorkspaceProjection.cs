using System.Text.Json;
using System.Text.Json.Serialization;

using MetricHarbor.Models;

namespace MetricHarbor.Persistence;

/// <summary>
/// Preserves scoped query columns and exact decimals for the HTTP response.
/// </summary>
internal sealed class WorkspaceProjection : IWorkspaceResult
{
    /// <summary>
    /// Materializes the selected report without a live database connection.
    /// </summary>
    /// <param name="text">
    /// Single report returned by the operation.
    /// </param>
    internal WorkspaceProjection(string text)
    {
        Columns = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(text)!;
    }

    /// <inheritdoc/>
    [JsonIgnore]
    public WorkspaceId? Identity => Columns.TryGetValue("id", out var id) ? new(id.GetGuid()) : null;

    /// <inheritdoc/>
    [JsonIgnore]
    public int? Affected => Columns.TryGetValue("count", out var count) ? count.GetInt32() :
        Columns.TryGetValue("revoked", out var revoked) ? revoked.GetInt32() : null;

    /// <summary>
    /// Operation-specific result set including optional columns and explicit nulls.
    /// </summary>
    [JsonExtensionData]
    public Dictionary<string, JsonElement> Columns
    {
        get;
    }
}

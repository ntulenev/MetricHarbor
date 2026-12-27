using System.Text.Json.Serialization;

namespace MetricHarbor.Transport;

/// <summary>
/// Explicit administrator choice for public access to a project's published views.
/// </summary>
/// <param name="Enabled">
/// Whether anyone may read published views without a session.
/// </param>
public sealed record ViewerAccessInput([property: JsonRequired] bool Enabled);

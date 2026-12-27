using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Project registration request.
/// </summary>
/// <param name="Slug">
/// Address.
/// </param>
/// <param name="Name">
/// Display label.
/// </param>
/// <param name="Admin">
/// Initial owner.
/// </param>
public sealed record ProjectInput(ProjectSlug Slug, string Name, UserId Admin);

using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// New display label for an existing field.
/// </summary>
/// <param name="Dataset">
/// Dataset in this project.
/// </param>
/// <param name="Revision">
/// Expected revision before applying the change.
/// </param>
/// <param name="Field">
/// Immutable field identity.
/// </param>
/// <param name="Label">
/// Requested display name.
/// </param>
public sealed record FieldRename(DatasetId Dataset, long Revision, FieldId Field,
    string Label) : WorkspaceInput;

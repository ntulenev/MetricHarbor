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
    string Label) : WorkspaceInput
{
    /// <summary>
    /// Enforces the locked dataset revision and immutable field identity.
    /// </summary>
    /// <param name="revision">
    /// Current stored revision.
    /// </param>
    /// <param name="fields">
    /// Current field identities on this dataset.
    /// </param>
    public void DemandTarget(long revision, IEnumerable<FieldId> fields)
    {
        if (Revision != revision)
            throw new Rejection("stale_revision");
        if (!fields.Contains(Field))
            throw new Rejection("invalid_request");
    }

    /// <summary>
    /// Normalized field name that can be read back through the dataset constructor.
    /// </summary>
    public string Label { get; } = Models.Label.Require(Label);
}

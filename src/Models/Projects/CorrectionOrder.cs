using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Corrections to a single measure in a reviewed dataset.
/// </summary>
/// <param name="Dataset">
/// Dataset in this project.
/// </param>
/// <param name="Field">
/// Stable field code.
/// </param>
/// <param name="Changes">
/// Requested row edits.
/// </param>
/// <param name="Stamp">
/// Dataset state at review.
/// </param>
/// <param name="Reason">
/// Reason retained in the audit history.
/// </param>
public sealed record CorrectionOrder(DatasetId Dataset, string Field,
    ImmutableArray<CorrectionItem> Changes, SourceStamp Stamp, string Reason) : WorkspaceInput
{
    /// <summary>
    /// Checks the entire selection against the active measure and normalizes its decimals.
    /// </summary>
    /// <param name="schema">
    /// Current dataset schema under the project lock.
    /// </param>
    /// <returns>
    /// A new correction containing only canonical, permitted values.
    /// </returns>
    public CorrectionOrder Validate(Dataset schema)
    {
        const int MAX_CHANGES = 100;
        var field = schema.Fields.SingleOrDefault(f => f.Key.Value == Field && !f.KeyPart &&
            f.Type == "number") ?? throw new Rejection("invalid_field");
        if (Changes.IsDefaultOrEmpty || Changes.Length > MAX_CHANGES)
            throw new Rejection("invalid_request");
        if (Changes.DistinctBy(c => c.Id).Count() != Changes.Length)
            throw new Rejection("duplicate_key");
        var normalized = Changes.Select(change =>
        {
            if (!FieldValue.TryNumber(change.Value, out var number))
                throw new Rejection("invalid_field_type");
            var value = FieldValue.Number(number).Text;
            if (!field.Allows(value))
                throw new Rejection("not_allowed");
            return change with
            {
                Value = value!
            };
        });
        return this with
        {
            Changes = [.. normalized]
        };
    }
}

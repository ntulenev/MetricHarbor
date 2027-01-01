using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Accepted input volume and optional distinct observation count across a bounded run.
/// </summary>
/// <param name="Receipts">
/// Found outcomes in the selected dataset.
/// </param>
/// <param name="AcceptedRows">
/// All accepted inputs including unchanged observations, or null for incomplete legacy evidence.
/// </param>
/// <param name="DistinctKeys">
/// Unique accepted identities, absent when any accepted batch lacks key evidence.
/// </param>
public sealed record Reconciliation(ImmutableArray<Receipt> Receipts, int? AcceptedRows, int? DistinctKeys)
{
    /// <summary>
    /// Bounds a receipt lookup before loading any evidence.
    /// </summary>
    /// <param name="batches">
    /// Batch identifiers supplied by the operator.
    /// </param>
    public static void Validate(IReadOnlyList<BatchId> batches)
    {
        if (batches.Count is < 1 or > MAX_BATCHES || batches.Any(b => b == null))
            throw new Rejection("invalid_request");
    }

    /// <summary>
    /// Counts overlapping keys once without disclosing any key marks to the caller.
    /// </summary>
    /// <param name="entries">
    /// One outcome per stored batch with its private key evidence.
    /// </param>
    /// <returns>
    /// A summary that distinguishes older receipts from verified key counts.
    /// </returns>
    public static Reconciliation Summarize(IEnumerable<(Receipt Result, string[] Marks)> entries)
    {
        var receipts = ImmutableArray.CreateBuilder<Receipt>();
        var keys = new HashSet<string>(StringComparer.Ordinal);
        int? total = 0;
        var known = true;
        foreach (var (result, marks) in entries)
        {
            receipts.Add(result);
            if (result.Status != "accepted")
                continue;
            var count = result.Inserted + result.Updated + result.Unchanged;
            if (!result.InputCountKnown)
                total = null;
            total += count;
            known &= result.InputCountKnown && count > 0 && marks.Length == count;
            keys.UnionWith(marks);
        }
        return new(receipts.ToImmutable(), total, known ? keys.Count : null);
    }

    private const int MAX_BATCHES = 50;
}

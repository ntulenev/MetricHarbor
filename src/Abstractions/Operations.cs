using System.Diagnostics.Metrics;

namespace MetricHarbor.Abstractions;

/// <summary>
/// Shared low-cardinality instruments for host, operations and storage.
/// </summary>
public static class Operations
{
    private static Meter Instruments { get; } = new("MetricHarbor");
    /// <summary>
    /// SQL execution time.
    /// </summary>
    public static Histogram<double> Database
    {
        get;
    } = Instruments.CreateHistogram<double>("harbor.database",
        "ms");
    /// <summary>
    /// Time to acquire a database connection.
    /// </summary>
    public static Histogram<double> Pool { get; } = Instruments.CreateHistogram<double>("harbor.pool", "ms");
    /// <summary>
    /// Elapsed coordination lock acquisition.
    /// </summary>
    public static Histogram<double> Locks
    {
        get;
    } = Instruments.CreateHistogram<double>("harbor.locks",
        "ms");
    /// <summary>
    /// Observation age in seconds.
    /// </summary>
    public static Histogram<double> Freshness
    {
        get;
    } =
        Instruments.CreateHistogram<double>("harbor.freshness", "s");
    /// <summary>
    /// Completed HTTP request duration.
    /// </summary>
    public static Histogram<double> Request
    {
        get;
    } = Instruments.CreateHistogram<double>("harbor.request",
        "ms");
    /// <summary>
    /// Committed import and validation duration.
    /// </summary>
    public static Histogram<double> Import
    {
        get;
    } = Instruments.CreateHistogram<double>("harbor.import",
        "ms");
}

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

    /// <summary>
    /// Counts aggregate cache outcomes without exposing project or filter values.
    /// </summary>
    public static Counter<long> SeriesCache { get; } = Instruments.CreateCounter<long>("harbor.series.cache");

    /// <summary>
    /// Counts tool outcomes independently of the transport status.
    /// </summary>
    public static Counter<long> ToolCalls { get; } = Instruments.CreateCounter<long>("harbor.tools");

    /// <summary>
    /// Tracks the number of SQL statements for one request by route template.
    /// </summary>
    public static Histogram<int> Commands { get; } = Instruments.CreateHistogram<int>("harbor.commands");

    /// <summary>
    /// Counts a database command against the current request, including commands that later fail.
    /// </summary>
    public static void CountCommand()
    {
        var activity = System.Diagnostics.Activity.Current;
        activity?.SetCustomProperty(COMMAND_COUNT, CommandCount() + 1);
    }

    /// <summary>
    /// Returns the number of statements started in the current request activity.
    /// </summary>
    /// <returns>
    /// Zero if the activity did not require a query.
    /// </returns>
    public static int CommandCount()
    {
        return System.Diagnostics.Activity.Current?.GetCustomProperty(COMMAND_COUNT) as int? ?? 0;
    }

    /// <summary>
    /// Records a duration both as an aggregate and on the current request.
    /// </summary>
    /// <param name="instrument">
    /// Pool, coordination or database histogram.
    /// </param>
    /// <param name="milliseconds">
    /// Elapsed time in milliseconds.
    /// </param>
    public static void RecordDuration(Histogram<double> instrument, double milliseconds)
    {
        instrument.Record(milliseconds);
        System.Diagnostics.Activity.Current?.SetCustomProperty(instrument.Name,
            Duration(instrument) + milliseconds);
    }

    /// <summary>
    /// Reads the cumulative duration for a request without recording query contents.
    /// </summary>
    /// <param name="instrument">
    /// Histogram whose measurements are accumulated.
    /// </param>
    /// <returns>
    /// Total milliseconds on this activity.
    /// </returns>
    public static double Duration(Histogram<double> instrument)
    {
        return System.Diagnostics.Activity.Current?.GetCustomProperty(instrument.Name) as double? ?? 0;
    }

    private const string COMMAND_COUNT = "harbor.sql.count";
}

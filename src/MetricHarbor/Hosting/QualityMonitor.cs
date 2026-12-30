namespace MetricHarbor;

/// <summary>
/// Checks durable delivery deadlines independently of portal traffic.
/// </summary>
internal sealed class QualityMonitor : BackgroundService
{
    /// <summary>
    /// Creates a periodic check with a fresh transaction scope for each pass.
    /// </summary>
    /// <param name="scan">
    /// Scoped check supplied by the host.
    /// </param>
    /// <param name="logger">
    /// Operational failure log.
    /// </param>
    internal QualityMonitor(Func<CancellationToken, Task> scan, ILogger<QualityMonitor> logger)
    {
        ArgumentNullException.ThrowIfNull(logger);
        _logger = logger;
        _scan = scan;
    }

    /// <inheritdoc/>
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(_interval);
        do
        {
            try
            {
                await _scan(stoppingToken);
            }
            catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
            {
                _logger.LogError("Delivery check failed with {ErrorType}. Retrying on the next tick.",
                    exception.GetType().Name);
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    private static readonly TimeSpan _interval = TimeSpan.FromMinutes(1);
    private readonly Func<CancellationToken, Task> _scan;
    private readonly ILogger<QualityMonitor> _logger;
}

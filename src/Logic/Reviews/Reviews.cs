using System.Collections.Immutable;

using MetricHarbor.Abstractions;
using MetricHarbor.Abstractions.Ports;
using MetricHarbor.Models;

namespace MetricHarbor.Logic;

/// <summary>
/// Coordinates calendar captures against the current publication and member list.
/// </summary>
public sealed class Reviews : IReviews, IReviewGuard
{
    /// <summary>
    /// Connects the review workflow to its dependencies.
    /// </summary>
    /// <param name="work">
    /// Project transactions.
    /// </param>
    /// <param name="access">
    /// Interactive authorization.
    /// </param>
    /// <param name="registry">
    /// Project state and audit.
    /// </param>
    /// <param name="store">
    /// Durable schedules.
    /// </param>
    /// <param name="views">
    /// Team selections.
    /// </param>
    /// <param name="boards">
    /// Visible publications.
    /// </param>
    /// <param name="catalog">
    /// Pinned metric schemas.
    /// </param>
    /// <param name="capture">
    /// Draft preparation.
    /// </param>
    /// <param name="clock">
    /// UTC clock.
    /// </param>
    public Reviews(IWork work, IAccess access, IRegistry registry, IReviewStore store, IViewStore views,
        IBoardStore boards, ICatalog catalog, IReportCapture capture, IClock clock)
    {
        _work = work;
        _access = access;
        _registry = registry;
        _store = store;
        _views = views;
        _boards = boards;
        _catalog = catalog;
        _capture = capture;
        _clock = clock;
    }

    /// <inheritdoc/>
    public Task<ReportCapacity> CapacityAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            await AuthorizeAsync(actor, project, false);
            var now = _clock.Now;
            var slots = await _store.SlotsAsync(project, now);
            return ReportCapacity.Forecast(now, slots, await EnabledAsync(project));
        }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<ReviewSchedule[]> ListAsync(Actor actor, ProjectId project, CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            await AuthorizeAsync(actor, project, false);
            var enabled = await _store.EnabledAsync(project);
            var paused = await _store.PausedAsync(project);
            // An older installation can already contain a stale approval. Return its actual write revision.
            return enabled.Select(s => s.Eligible ? s.Schedule :
                s.Schedule.Pause("review") with
                {
                    Revision = s.Schedule.Revision
                }).Concat(paused).ToArray();
        }, false, token, snapshot: true);

    /// <inheritdoc/>
    public async Task InvalidateAsync(ProjectId project, string actor, string channel)
    {
        foreach (var (schedule, eligible) in await _store.EnabledAsync(project))
        {
            if (eligible)
                continue;
            var paused = schedule.Pause("review");
            await _store.SuspendAsync(project, paused);
            await _registry.AuditAsync(project, actor, "reviews.schedule", schedule.View.ToString(),
                paused.Status, channel);
        }
    }

    private async Task<ReviewSchedule[]> EnabledAsync(ProjectId project) =>
        (await _store.EnabledAsync(project)).Where(s => s.Eligible).Select(s => s.Schedule).ToArray();

    /// <inheritdoc/>
    public Task<ReportCapacity> PreviewAsync(Actor actor, ProjectId project, ViewId view,
        ReviewCadence cadence, long? viewRevision, long? publication, long expected,
        CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            var scope = await AuthorizeAsync(actor, project, false);
            scope.Demand("admin");
            var current = await _store.FindAsync(project, view);
            Revision.Check(expected, current?.Revision ?? INITIAL_REVISION);
            var proposed = await ProposedAsync(scope, view, cadence, viewRevision, publication,
                expected, current);
            var all = await EnabledAsync(project);
            var now = _clock.Now;
            return ReportCapacity.Forecast(now, await _store.SlotsAsync(project, now),
                [.. all.Where(item => item.View != view), proposed]);
        }, false, token, snapshot: true);

    private async Task<ReviewSchedule> ProposedAsync(Scope scope, ViewId view, ReviewCadence cadence,
        long? viewRevision, long? publication, long expected, ReviewSchedule? current)
    {
        var project = scope.Project.Id;
        var selected = await ValidateViewAsync(project, view);
        ReviewSchedule.RequireApproval(selected, viewRevision, publication);
        var zone = (await _registry.SettingsAsync(scope.Project)).Preferences.Zone;
        var cutoff = cadence.Boundary(LocalDay(zone));
        var next = new ReviewSchedule(view, selected.Name, selected.Revision, cadence, zone, cutoff,
            expected + 1, "scheduled", 0);
        if (await _store.PriorAsync(project, next, cutoff) is { } existing)
            next = next.Complete(cutoff, existing) with
            {
                Status = "already captured",
                Revision = expected + 1,
                Draft = current?.ViewRevision == selected.Revision && current.Draft == existing
                    ? existing : null
            };
        return next;
    }

    /// <inheritdoc/>
    public Task<ReviewSchedule> ConfigureAsync(Actor actor, ProjectId project, ViewId view,
        ReviewCadence cadence, long? viewRevision, long? publication, long expected,
        CancellationToken token) =>
        _work.RunAsync(async () =>
        {
            var scope = await AuthorizeAsync(actor, project, true);
            var current = await _store.FindAsync(project, view);
            Revision.Check(expected, current?.Revision ?? INITIAL_REVISION);
            ReviewSchedule next;
            if (!cadence.Enabled)
            {
                if (current == null || current.Status == "view deleted")
                    throw new Rejection("not_found");
                next = current.Pause();
            }
            else
            {
                next = await ProposedAsync(scope, view, cadence, viewRevision, publication,
                    expected, current);
                var now = _clock.Now;
                var all = await EnabledAsync(project);
                var expires = (await _store.SlotsAsync(project, now)).Select(slot => slot.Expires);
                ReportCapacity.RequireSchedule(now, [.. expires],
                    [.. all.Where(item => item.View != view), next]);
            }
            var owner = (await _access.AccountAsync(actor)).Id;
            await _store.SaveAsync(project, owner, next, next.DueAt(_clock.Now));
            await _registry.AuditAsync(project, scope.Actor, "reviews.schedule", view.ToString(),
                next.Status, scope.Channel);
            return next;
        }, false, token);

    /// <inheritdoc/>
    public async Task ScanAsync(CancellationToken token)
    {
        var due = await _work.RunAsync(Workload.Review, () => _store.DueAsync(_clock.Now), false, token);
        foreach (var task in due)
        {
            token.ThrowIfCancellationRequested();
            try
            {
                await _work.RunAsync(Workload.Review, () => PrepareAsync(task), false, token);
            }
            catch (Exception error) when (!token.IsCancellationRequested)
            {
                // Capture and progress roll back together. Record failure in a fresh transaction.
                await _work.RunAsync(Workload.Review, async () =>
                {
                    await _registry.LoadAsync(task.Project, true);
                    if (await CurrentAsync(task) is { } current)
                    {
                        var transient = error is Rejection { Code: "stale_revision" } &&
                            await IsCurrentAsync(task.Project, current);
                        var failed = error is Rejection { Code: "report_capacity" }
                            ? current.Pause("capacity reached")
                            : current.Fail(!transient && error is Rejection);
                        await _store.SaveAsync(task.Project, task.Owner, failed, failed.DueAt(_clock.Now));
                        await _registry.AuditAsync(task.Project, task.Owner.ToString(), "reviews.capture",
                            task.View.ToString(), failed.Status, "worker");
                    }
                    return true;
                }, false, token);
            }
        }
    }

    /// <inheritdoc/>
    public Task<ReviewFeed> FeedAsync(Actor actor, ProjectId project, bool drafts,
        (int Cursor, int Limit) window, CancellationToken token)
        => _work.RunAsync(async () =>
        {
            var scope = await AuthorizeAsync(actor, project, false, !drafts);
            return await _store.FeedAsync(project, new(Guid.Parse(scope.Actor)), drafts, _clock.Now, window);
        }, false, token, snapshot: true);

    /// <inheritdoc/>
    public Task<bool> SubscribeAsync(Actor actor, ProjectId project, bool enabled, CancellationToken token)
        => _work.RunAsync(async () =>
        {
            var scope = await AuthorizeAsync(actor, project, true, true);
            await _store.SubscribeAsync(project, new(Guid.Parse(scope.Actor)), enabled);
            return enabled;
        }, false, token);

    /// <inheritdoc/>
    public Task<SharingInventory> InventoryAsync(Actor actor, ProjectId project, CancellationToken token)
        => _work.RunAsync(async () =>
        {
            var scope = await AuthorizeAsync(actor, project, false);
            scope.Demand("admin");
            var boards = await _boards.ListAsync(project, true);
            return new SharingInventory(scope.Project.AnonymousViewer, scope.Project.Revision,
                [.. boards.Select(b => new SharingEntry(b.Id, b.Design.Name, b.Revision,
                    b.Widgets.Count(), b.Readings().Select(w => (w.MetricId, w.MetricVersion))
                        .Distinct().Count(), b.Widgets.Count(w => w.Record != null),
                    [.. b.Widgets.Where(w => w.Detail != null && w.Detail.Dashboard != b.Id)
                        .Select(w => w.Detail!.Dashboard)
                        .Concat(b.Design.Pages.SelectMany(p => p.Sections)
                            .SelectMany(s => s.Blocks ?? [])
                            .Select(block => block.Dashboard).OfType<DashboardId>()).Distinct()]))]);
        }, false, token);

    private async Task<bool> PrepareAsync(ReviewDue task)
    {
        var project = await _registry.LoadAsync(task.Project, true);
        Operations.RecordWork(Operations.QueueLag, Workload.Review, _clock.Now - task.DueAt);
        var schedule = await CurrentAsync(task);
        if (schedule == null)
            return false;
        if (project.Archived || !await _store.ActiveAsync(project.Id, task.Owner) ||
            (await _registry.SettingsAsync(project)).Preferences.Zone != schedule.Zone)
            throw new Rejection("forbidden");
        var selected = await ValidateViewAsync(project.Id, task.View);
        Revision.Check(schedule.ViewRevision, selected.Revision);
        var end = schedule.Cadence.Boundary(LocalDay(schedule.Zone));
        if (end < schedule.Next)
            return false;
        var prior = await _store.PriorAsync(project.Id, schedule, end);
        var completed = schedule.Complete(end, prior ?? new EditionId(Guid.NewGuid()));
        if (prior == null)
        {
            var choices = selected.Selection.Filters;
            var query = new MetricQuery(schedule.Cadence.Shift(end, false), end, "total", null,
                choices.Where(f => f.Values.Length == 1)
                    .ToImmutableDictionary(f => f.Field.ToString(), f => f.Values[0]),
                AnyOf: choices.Where(f => f.Values.Length > 1)
                    .ToImmutableDictionary(f => f.Field.ToString(), f => f.Values));
            await _capture.CaptureAsync(project.Id, completed.Draft!, selected.Dashboard, selected.Page,
                selected.Publication, query, task.Owner.ToString(), selected.Name);
            await _store.RecordAsync(project.Id, completed);
        }
        await _store.SaveAsync(project.Id, task.Owner, completed, completed.DueAt(_clock.Now));
        return true;
    }

    private async Task<bool> IsCurrentAsync(ProjectId project, ReviewSchedule state)
    {
        var selected = await _views.TeamAsync(project, state.View);
        return selected?.Revision == state.ViewRevision &&
            (await _boards.ListAsync(project, true, selected.Dashboard))
                .Any(board => board.Revision == selected.Publication);
    }

    private async Task<ReviewSchedule?> CurrentAsync(ReviewDue due)
    {
        var current = await _store.FindAsync(due.Project, due.View, due.Revision);
        return current is { Cadence.Enabled: true } ? current : null;
    }

    private DateOnly LocalDay(string zone) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(_clock.Now,
            TimeZoneInfo.FindSystemTimeZoneById(zone)));

    private async Task<LiveView> ValidateViewAsync(ProjectId project, ViewId view)
    {
        var selected = await _views.TeamAsync(project, view) ?? throw new Rejection("not_found");
        var board = (await _boards.ListAsync(project, true, selected.Dashboard)).SingleOrDefault()
            ?? throw new Rejection("not_found");
        selected.RequireCurrent(board, await _catalog.ListAsync(project, true, selected.Dashboard));
        var page = board.Design.Pages.Single(p => p.Id == selected.Page);
        ReportEdition.Select(page, new(selected.Selection.From, selected.Selection.To, "total",
            null, ImmutableDictionary<string, string>.Empty));
        return selected;
    }

    private async Task<Scope> AuthorizeAsync(Actor actor, ProjectId project, bool write,
        bool member = false)
    {
        if (actor == Actor.Visitor || actor.Service || actor.Channel == "demo")
            throw new Rejection("forbidden");
        var scope = await _access.EnterAsync(actor, project, write, false);
        if (scope.Project.Archived)
            throw new Rejection("forbidden");
        scope.Demand(member ? "admin editor viewer" : write ? "admin" : "admin editor");
        return scope;
    }

    private const int INITIAL_REVISION = 1;

    private readonly IWork _work;
    private readonly IAccess _access;
    private readonly IRegistry _registry;
    private readonly IReviewStore _store;
    private readonly IViewStore _views;
    private readonly IBoardStore _boards;
    private readonly ICatalog _catalog;
    private readonly IReportCapture _capture;
    private readonly IClock _clock;
}

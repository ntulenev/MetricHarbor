using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class WorkspaceTests
{
    [Fact]
    public void RequireAnIdentityAndMatchingPayloadForEveryOperation()
    {
        var request = new WorkspaceId(Guid.NewGuid());
        foreach (var panel in WorkspaceAction.Panels)
        {
            var query = new WorkspaceCommand(panel, null, new PanelPage(0, 0));
            query.Validate();
            Assert.False(query.Writes);
            Assert.Throws<Rejection>(() => (query with { Request = request }).Validate());
            Assert.Throws<Rejection>(() => (query with { Input = new BackupSchedule(1) }).Validate());
        }
        foreach (var action in WorkspaceAction.Commands)
        {
            var wrong = new WorkspaceCommand(action, request, new PanelPage(0, 0));
            Assert.Throws<Rejection>(() => wrong.Validate());
            Assert.Throws<Rejection>(() => (wrong with { Request = null }).Validate());
        }
        var invalid = new WorkspaceCommand("label-field", request, new BackupSchedule(1));
        Assert.Throws<Rejection>(() => invalid.Validate());
        new WorkspaceCommand("backup", request, null).Validate();
    }

    [Fact]
    public void RequireCurrentConsumersForSwitchingButAllowAbandonment()
    {
        var stale = new DeliveryState("compared", true, true, true, true, false);
        Assert.Equal("stale_revision", Assert.Throws<Rejection>(() => stale.Demand("cutover")).Message);
        stale.Demand("abandon");
        (stale with
        {
            ConsumersCurrent = true
        }).Demand("cutover");
        var live = stale with
        {
            Stage = "live"
        };
        Assert.Throws<Rejection>(() => live.Demand("rollback"));
    }

    [Fact]
    public void RenameMustRoundTripThroughDatasetLabels()
    {
        var dataset = new DatasetId(Guid.NewGuid());
        var field = new FieldId(Guid.NewGuid());
        var boundary = string.Concat(Enumerable.Repeat("\U0001F30A", 80));
        Assert.Equal(boundary, new FieldRename(dataset, 1, field, boundary).Label);
        var rename = new FieldRename(dataset, 1, field, " Location ");
        Assert.Equal("Location", rename.Label);
        rename.DemandTarget(1, [field]);
        Assert.Throws<Rejection>(() => rename.DemandTarget(2, [field]));
        Assert.Throws<Rejection>(() => rename.DemandTarget(1, [new FieldId(Guid.NewGuid())]));
        foreach (var bad in new[] { boundary + "s", "\u2003", "a\0b" })
            Assert.Throws<Rejection>(() => new FieldRename(dataset, 1, field, bad));
    }

    [Fact]
    public void DeliveryChangesCompareBothOwnerAndTimerEvenWhenDisabling()
    {
        var owner = new UserId(Guid.NewGuid());
        var change = new DeliveryExpectation(new(Guid.NewGuid()), owner, 0);
        change.DemandCurrent(new(null, 0));
        var active = new DeliveryExpectationSnapshot(owner, 24);
        Assert.Equal("missing_revision", Assert.Throws<Rejection>(() => change.DemandCurrent(active)).Code);
        var reviewed = change with
        {
            Expected = active
        };
        reviewed.DemandCurrent(active);
        DeliveryExpectationSnapshot[] stale = [new(owner, 0), new(new UserId(Guid.NewGuid()), 24)];
        foreach (var other in stale)
            Assert.Equal("stale_revision",
                Assert.Throws<Rejection>(() => reviewed.DemandCurrent(other)).Code);
    }

    [Fact]
    public void MonitorOnlyWithAnActiveAssigneeInTheProject()
    {
        var expectation = new DeliveryExpectation(new(Guid.NewGuid()), new(Guid.NewGuid()), 1);
        expectation.DemandOwner("editor", false);
        expectation.DemandOwner("admin", false);
        Assert.Throws<Rejection>(() => expectation.DemandOwner("viewer", false));
        Assert.Throws<Rejection>(() => expectation.DemandOwner("admin", true));
        Assert.Throws<Rejection>(() => expectation.DemandOwner(null, false));
        (expectation with
        {
            Owner = null,
            Hours = 0
        }).DemandOwner(null, true);
    }

    [Fact]
    public void ProtectMigrationCheckpoints()
    {
        var comparing = new DeliveryState("compared", true, true, true, true);
        comparing.Demand("cutover");
        (comparing with
        {
            Stage = "live"
        }).Demand("rollback");
        (comparing with
        {
            Owned = false
        }).Demand("takeover");
        new DeliveryState("staging", false, true, false, false).Demand("stage");
        var expired = comparing with
        {
            RecoveryReady = false
        };
        Assert.Throws<Rejection>(() => expired.Demand("cutover"));
        Assert.Throws<Rejection>(() => (expired with { Stage = "live" }).Demand("rollback"));
        Assert.Throws<Rejection>(() => comparing.Demand("rollback"));
        Assert.Throws<Rejection>(() => (comparing with { Matches = false }).Demand("cutover"));
        Assert.Throws<Rejection>(() => (comparing with { Owned = false }).Demand("abandon"));
        Assert.Throws<Rejection>(() => (comparing with { Migration = false }).Demand("cutover"));
        Assert.Throws<Rejection>(() => new DeliveryState("ready", false, true, false, false).Demand("pause-upload"));
    }

    [Fact]
    public void RequireLatestVerificationAndCurrentAccessForRecovery()
    {
        var job = new RecoveryState("backup", "complete", true, true, true, true);
        job.Demand("recover");
        (job with
        {
            Current = false
        }).Demand("expire");
        (job with
        {
            Stage = "failed"
        }).Demand("retry");
        Assert.Throws<Rejection>(() => (job with { Verified = false }).Demand("recover"));
        Assert.Throws<Rejection>(() => (job with { Current = false }).Demand("recover"));
        Assert.Throws<Rejection>(() => (job with { Authorized = false }).Demand("verify"));
        Assert.Throws<Rejection>(() => job.Demand("cancel"));
    }

    [Theory]
    [InlineData("line", 4, 5)]
    [InlineData("bar", 4, 5)]
    [InlineData("table", 4, 5)]
    [InlineData("kpi", 3, 3)]
    public void ProtectReadingSpace(string kind, int width, int height)
    {
        new Layout(0, 0, width, height).RequireReadable(kind);
        Assert.Throws<Rejection>(() => new Layout(0, 0, width - 1, height).RequireReadable(kind));
        Assert.Throws<Rejection>(() => new Layout(0, 0, width, height - 1).RequireReadable(kind));
    }

    [Fact]
    public void BoundSchedulesAndBulkChangesBeforeStorage()
    {
        var request = new WorkspaceId(Guid.NewGuid());
        var schedule = new WorkspaceCommand("schedule", request, new BackupSchedule(7));
        var target = new DatasetId(Guid.NewGuid());
        var limit = new WorkspaceCommand("expect", request, new DeliveryExpectation(target, null, 8760));
        var item = new GrantRevision(new(Guid.NewGuid()), 1);
        var revoke = new WorkspaceCommand("revoke-selected", request, new GrantSelection([item]));
        schedule.Validate();
        limit.Validate();
        revoke.Validate();
        Assert.Throws<Rejection>(() => (schedule with { Input = new BackupSchedule(-1) }).Validate());
        Assert.Throws<Rejection>(() => (schedule with { Input = new BackupSchedule(8) }).Validate());
        var late = new DeliveryExpectation(target, null, 8761);
        Assert.Throws<Rejection>(() => (limit with { Input = late }).Validate());
        Assert.Throws<Rejection>(() => (revoke with { Input = new GrantSelection([]) }).Validate());
        Assert.Throws<Rejection>(() => new WorkspaceId(Guid.Empty));
    }

    [Fact]
    public void RefuseRepeatedRowsAndPreserveTheReviewedSelection()
    {
        var schema = Dataset.Define(new(Guid.NewGuid()), new("events"), "Events", "UTC", "instant",
            [new(new(Guid.NewGuid()), new("count"), "Count", "number", true, false, [])]);
        var change = new CorrectionItem(new(Guid.NewGuid()), 1, "-12");
        var order = new CorrectionOrder(schema.Id, "count", [change], new(1, null, null), "Recount");
        Assert.Equal("-12", Assert.Single(order.Validate(schema).Changes).Value);
        var duplicate = order with
        {
            Changes = [change, change]
        };
        Assert.Equal("duplicate_key", Assert.Throws<Rejection>(() => duplicate.Validate(schema)).Message);
        Assert.Single(order.Changes);
    }

    [Fact]
    public void ValidateDeliveryManifestAndRejectMalformedFingerprints()
    {
        var plan = new DeliveryPlan(new(Guid.NewGuid()), 1, null, null, new(1, null, null),
            1, null, [new string('a', 64)]);
        plan.Validate();
        Assert.Throws<Rejection>(() => (plan with { Chunks = ["wrong"] }).Validate());
        Assert.Throws<Rejection>(() => (plan with { Count = 0 }).Validate());
    }
}

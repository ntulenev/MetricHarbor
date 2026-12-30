using MetricHarbor.Abstractions;
using MetricHarbor.Logic;
using MetricHarbor.Models;

using Moq;

namespace MetricHarbor.Logic.Tests;

public sealed class WorkspaceTests
{
    [Fact]
    public async Task RejectMismatchedInputBeforeOpeningTheProjectAsync()
    {
        var work = new Mock<IWork>();
        work.Setup(x => x.RunAsync(It.IsAny<Func<Task<IWorkspaceResult>>>(), false,
                CancellationToken.None, false))
            .Returns((Func<Task<IWorkspaceResult>> run, bool _, CancellationToken _, bool _) => run());
        var access = new Mock<IAccess>(MockBehavior.Strict);
        var service = new Workspace(work.Object, access.Object, Mock.Of<IWorkspaceStore>(),
            Mock.Of<IDataStore>(), Mock.Of<ISourceSwitcher>());
        var command = new WorkspaceCommand("label-field", new(Guid.NewGuid()), new BackupSchedule(1));
        var error = await Assert.ThrowsAsync<Rejection>(() => service.RunAsync(
            new("issuer", "operator", "Operator"), new(Guid.NewGuid()), command, CancellationToken.None));
        Assert.Equal("invalid_request", error.Message);
        access.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("cutover", "admin", "Ready", false, false, null)]
    [InlineData("rollback", "admin", "Restore", false, false, null)]
    [InlineData("rollback", "admin", "Restore", true, false, null)]
    [InlineData("cutover", "admin", "Ready", false, true, "dependency")]
    [InlineData("rollback", "editor", "Restore", false, false, "forbidden")]
    [InlineData("cutover", "admin", " ", false, false, "dependency")]
    public async Task SwitchOnlyOnceAndCheckpointAfterSuccessAsync(string action, string role,
        string reason, bool replay, bool failure, string? refusal)
    {
        var user = new UserId(Guid.NewGuid());
        var project = Project.Create(new("demo"), "Demo", user);
        var actor = new Actor("issuer", "operator", "Operator");
        var request = new WorkspaceId(Guid.NewGuid());
        var job = new WorkspaceId(Guid.NewGuid());
        var command = new WorkspaceCommand(action, request, new JobTransition(job, reason));
        var pair = new SourcePair(new(Guid.NewGuid()), new(Guid.NewGuid()));
        var work = new Mock<IWork>();
        work.Setup(x => x.RunAsync(It.IsAny<Func<Task<IWorkspaceResult>>>(), false,
                CancellationToken.None, false))
            .Returns((Func<Task<IWorkspaceResult>> run, bool _, CancellationToken _, bool _) => run());
        var access = new Mock<IAccess>();
        access.Setup(x => x.EnterAsync(actor, project.Id, true, false))
            .ReturnsAsync(new Scope(project, role, user.Value.ToString(), "rest"));
        var store = new Mock<IWorkspaceStore>(MockBehavior.Strict);
        var switcher = new Mock<ISourceSwitcher>(MockBehavior.Strict);
        var sequence = new MockSequence();
        store.InSequence(sequence).Setup(x => x.ExecuteAsync(project.Id, user, command))
            .ReturnsAsync(new JobReceipt(job));
        store.InSequence(sequence).Setup(x => x.BeginSwitchAsync(project.Id, request, user))
            .ReturnsAsync(replay ? null : pair);
        switcher.InSequence(sequence).Setup(x => x.SwitchAsync(project.Id, pair, user))
            .Returns(() => failure ? Task.FromException(new Rejection("dependency")) : Task.CompletedTask);
        store.InSequence(sequence).Setup(x => x.CheckpointAsync(project.Id, request, user))
            .Returns(Task.CompletedTask);
        var service = new Workspace(work.Object, access.Object, store.Object,
            Mock.Of<IDataStore>(), switcher.Object);
        Task<IWorkspaceResult> ExecuteAsync()
        {
            return service.RunAsync(actor, project.Id, command, CancellationToken.None);
        }

        if (refusal == null)
            Assert.Equal(job, (await ExecuteAsync()).Identity);
        else
            Assert.Equal(refusal, (await Assert.ThrowsAsync<Rejection>(ExecuteAsync)).Message);
        store.Verify(x => x.ExecuteAsync(project.Id, user, command),
            refusal == null || failure ? Times.Once() : Times.Never());
        switcher.Verify(x => x.SwitchAsync(project.Id, pair, user),
            !replay && (refusal == null || failure) ? Times.Once() : Times.Never());
        store.Verify(x => x.CheckpointAsync(project.Id, request, user),
            !replay && refusal == null ? Times.Once() : Times.Never());
    }
}

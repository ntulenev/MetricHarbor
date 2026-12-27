# MetricHarbor engineering rules

Use English for code, UI, documentation and history. Use synthetic fixtures only. Never commit credentials or personal workspace links.
Follow docs/architecture.md. Change an invariant in its owning domain aggregate and add success and refusal tests. Keep SQL in Persistence and wire formats at the edge.
Use typed identifiers through storage and immutable snapshots. Inject services through explicit interface registrations in Hosting/Composition.cs. Resolve raw configuration and DI only there. Validate options on startup. Require and guard loggers with ArgumentNullException.ThrowIfNull before work, never use null loggers.
One sealed type per file where applicable, file-scoped namespaces, four spaces, Allman, Async suffix. Name non-obvious literals. Keep constants and fields last, including tests. Group domain files by responsibility.
Document every production type and public or internal member. Use a meaningful multiline summary, named nonempty param tags and returns for results, or inheritdoc for inherited contracts. Align XML and follow src/.editorconfig. Never bypass analyzers.
Run the checks in docs/implementation.md. Use only disposable databases for automated tests. Stop local builds before merging. After every merge run ./build/Clean.ps1 -Apply or verify that the local post-merge hook did so. Keep test scratch files under the test project’s bin/TestRuns directory. Never remove unrelated files.

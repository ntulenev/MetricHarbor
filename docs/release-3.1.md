# MetricHarbor 3.1.0-rc.1

This candidate adds visual history to [report editions](report-editions.md).
It keeps schema 030 and the existing access rules. Version 3.0.1 remains the
stable release.

## What changed

1. Manual and scheduled captures include chart settings, section order, grid
   positions, tabs and captions. They exclude live links and annotation history.
2. Readers can inspect saved charts, expand sections and switch to exact values
   without retrieving current dashboard data. Older captures keep their tables.
3. **Compare editions** compares two published selections with the same page,
   publication and filters. Each metric has a shared scale across both periods.
   Missing periods stay visible. A measured zero is distinct from a missing value.
4. **Print / Save PDF** uses the browser print dialog for saved reports and
   comparisons. It rechecks access before rendering all result rows locally.
5. Search and filter the history, move between editions, and find corrections
   from the original report. Withdrawn or expired editions remain subject to the
   existing access and retention rules.

## Upgrade and rollback

Use the [3.0 procedure](release-3.0.md#upgrade-and-rollback), including the
installation backup and matching keys. The new presentation field in the
[API contract](openapi.json) is optional. No database migration or backfill is
needed from 3.0.1. The existing 2 MiB limit includes the new presentation
metadata. A capture close to the limit may require a smaller page or period.

An older host does not display the new chart metadata and may discard it when
rewriting a draft. Pause report writes before rolling back and retain the
pre-upgrade backup. A restore returns to that point in time. Keep restored
instances isolated and use the [quarantine procedure](backups.md).
Installations upgrading from 2.x must also review [public sharing](public-sharing.md)
before applying migration 030.

## Verification

Run the [routine regression suite](implementation.md), then exercise the
report flows with a disposable installation.

```powershell
npm run typecheck
npx playwright test report-editions.spec.js report-print.spec.js report-charts.spec.js
node tests/predecessor.mjs v3.0.1
```

Local checks passed for 186 .NET tests, 191 client tests, four integration
workflows and nine targeted Chromium scenarios. The browser checks covered
mobile and desktop layouts, both themes, chart tabs, the legacy fallback,
correction history, disabled access after expiry and printing beyond the
first 100 rows. The populated 3.0.1 upgrade and isolated rollback both
retained schema 030. Type checking and .NET formatting also passed.

The [accepted 3.0 baseline](capacity-diagnostics.md#accepted-local-baseline)
is unchanged. This candidate makes no new throughput or latency claim.

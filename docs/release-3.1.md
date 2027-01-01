# MetricHarbor 3.1.0

This release adds visual history to [report editions](report-editions.md).
It keeps schema 030 and the existing access rules. The application version,
portal footer and Helm chart identify the stable release.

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

## Corrections since RC.1

| Audit finding | Change in 3.1.0 | Regression coverage |
| --- | --- | --- |
| The comparison check accepted different reporting calendars and transforms. | Check the aggregation, grouping, weekdays, excluded dates, analysis settings and each widget identity before computing a difference. | [Comparison tests](../tests/client/edition-compare.test.js) |
| The last days of a longer month could inflate the change count. | Label unmatched periods **Unpaired**. Count only differences within comparable periods. Keep all dates in print. | [Date alignment](../tests/client/edition-compare.test.js) and [multi-page export](../tests/e2e/report-print.spec.js) |
| A small fractional difference against a large total could disappear. | Preserve the full decimal range of the two inputs when subtracting. | [Exact signed changes](../tests/client/edition-compare.test.js) |
| An expired original could remain visible after a failed attempt to reopen it. | Clear the stale comparison, recheck access to the correction and disable the expired link. A failed initial history request offers a retry. | [Mobile reader](../tests/e2e/report-editions.spec.js) |
| Combined charts omitted filter and freshness context. | Label the effective range and each series, show stale readings, remove duplicate help and retain the reader's preferred display within the dialog. | [Chart panels](../tests/e2e/report-charts.spec.js) |
| A second print job could include an earlier sheet. Trend rows and paired rate inputs were missing. | Clear pending print content, include daily readings and preserve inputs for both sides. | [Print tests](../tests/e2e/report-print.spec.js) |

## Upgrade and rollback

Use the [3.0 procedure](release-3.0.md#upgrade-and-rollback), including the
installation backup and matching keys. The new presentation field in the
[API contract](openapi.json) is optional. No database migration or backfill is
needed from 3.0.1 or 3.1.0-rc.1. The existing 2 MiB limit includes the new presentation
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
npx playwright test report-editions.spec.js report-print.spec.js report-charts.spec.js harbour.spec.js
node tests/predecessor.mjs v3.0.1
node tests/predecessor.mjs v3.1.0-rc.1
```

Local checks passed for 186 .NET tests, 192 client tests, four integration
workflows and 11 targeted Chromium scenarios. The browser checks covered
mobile and desktop layouts, both themes, chart tabs, the legacy fallback,
correction history, disabled access after expiry and printing beyond the
first 100 rows. Type checking and .NET formatting also passed.

Populated upgrades from 3.0.1 and 3.1.0-rc.1 and their isolated rollback
checks retained schema 030. The 3.0.1 reports kept their table data without
receiving invented presentation settings. Every saved chart setting in the
RC.1 original and its correction survived the upgrade.

The [accepted 3.0 baseline](capacity-diagnostics.md#accepted-local-baseline)
is unchanged. Performance testing was outside the scope of this release check.

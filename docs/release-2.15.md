# MetricHarbor 2.15.0-rc.1

Open **Report editions** on a published page to [prepare a dated edition](report-editions.md).
A draft freezes aggregate readings, units, dates and filters. Editors can approve,
withdraw or correct an edition. Readers can compare the reviewed values with
current observations and export either table.

## Supported scope

One page may contain up to 16 aggregate widgets. This candidate excludes record
tables, hourly and dual-axis pages. Captures are limited to 2 MiB each and 200
retained editions per project. Retention is 365 days. Review storage needs before
enabling recurring captures.

## Deployment

Apply migrations through 028 and deploy matching client and server assets.
Configure runtime access to report_editions. The restoration quarantine returns
published reports to private drafts. Roll back with the pre-upgrade database,
keys and application after reconciling intervening changes.

The synthetic regression checks cover corrections, publication changes, access
removal, gaps, approval and withdrawal. Performance, browser acceptance and a
full installation recovery rehearsal remain separate.

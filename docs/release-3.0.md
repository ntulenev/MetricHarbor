# MetricHarbor 3.0.0-rc.1

This candidate introduces a breaking change to anonymous access. The latest stable release remains 2.12.1. Review the [public sharing upgrade guide](public-sharing.md) before running migration 030.

## What changes

A project administrator can approve up to 200 published dashboards for one visitor address. Open **Members → Anonymous viewing**, select revisions and choose **Review visitor access**. Inspect the pages, chart titles, restrictions, context and detail links. Expand **Preview filter choices** to check observed values for the selected range. A preview grants no access.

Approval replaces the complete list. The data remains live, including future observations and corrections. Publishing a new dashboard or replacing a layout requires explicit approval of that revision. Other approved dashboards remain available. Disable the address to withdraw everything or rotate it to invalidate the previous link.

| Consumer | Effect of upgrading |
| --- | --- |
| Visitor using an old URL | All earlier addresses stop working. Obtain a replacement from the project administrator. |
| Public API client | Public v1 GET requests return 410. Use the [public v2 routes](api.md#public-links) for approved layouts, pinned metadata, widget calculations and scoped choices. General metric queries require authentication. |
| Signed-in members and integrations | Published dashboard access, authenticated ingestion, REST and MCP continue under the existing permissions. Team views, reports, alerts and record details stay private. |
| Project administrator | The old enable operation returns 410. The emergency disable operation remains available. Audit events identify each approved revision and actor. |

CSV downloads use returned chart values. Data already downloaded cannot be revoked. A visitor can change permitted filters and dates. Use a summary page when underlying labels or small group sizes would disclose sensitive information.

## Earlier candidates included

- [2.13.0-rc.2](release-2.13.md) adds alert scope and evaluation dates, correction checks and independent loading of alert context.
- [2.14.0-rc.1](release-2.14.md) adds personal and team views, favorites, defaults and explicit repair after a publication changes.
- [2.15.0-rc.1](release-2.15.md) adds dated aggregate reports, corrections, approval, comparison and withdrawal. Read the [capture and retention limits](report-editions.md#limits-and-recovery) before selecting a page.
- [2.16.0-rc.1](release-2.16.md) adds recurring private drafts, member notifications and the read-only sharing inventory.

## Upgrade and rollback

1. Inventory clients before the upgrade. Keep incompatible clients on 2.x until they can migrate. Stop writers and scheduled work, block public traffic and back up the matching PostgreSQL database, keys, settings and image.
2. Run migrations in order through 030 with no older replicas serving requests. Check runtime privileges, readiness and `/version`. Keep visitor access disabled until the administrator reviews each project.
3. Approve only the required dashboards. Verify both allowed and denied reads before distributing replacement links. Follow the [cutover checklist](public-sharing.md#upgrade-and-verify).
4. To roll back, isolate and restore the complete matching installation. Use [quarantine](deployment.md#recovery-and-rollback), reconcile later writes and revocations, and review memberships, held reports and paused schedules. A 2.x application cannot enforce the 3.0 approval model. Keep public access off.

## Verification scope

Local type checking passed. The final `npm test` run passed 149 .NET tests, 144 client tests and the demo, quality, report and proposal integration workflows with synthetic projects and disposable PostgreSQL databases. The [sharing regression](../tests/public-access.mjs) checks restricted preview, observed choice parity, unpublished resources, revision conflicts, old routes, address rotation and withdrawal. [Publication regression](../tests/proposals.mjs) exercises replacement, reapproval, service scoping and member-only content.

Stable promotion remains open. Run desktop and mobile acceptance in both themes, the capacity matrix, a populated upgrade from the supported releases, an isolated restore and site acceptance. The independent metadata startup experiment remains excluded pending measurement. See the [stable release criteria](roadmap-3.0.md#stable-release-decisions).

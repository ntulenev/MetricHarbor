# Saved dashboard views

A view remembers selections. It reads current published observations each time you open it.
Corrections can change the total. A view contains no private notes, comparisons or raw records.

## Personal selections

On a published page, set the dates and filters and apply them. Expand **My views**, name
the view and choose fixed dates or the last completed calendar month or quarter in UTC.
Choose **Default for this page** to apply it on a fresh visit. A link with filters and
Back navigation take precedence over defaults. Saving a new default clears the previous one.

Opening the dashboard requests personal defaults only. Expanding **My views** loads
the full list. History entries also check the original account, publication and saved
revision before restoring a selection. If your defaults cannot be checked, choose
**Retry** or explicitly **Open published defaults**. Readings and exports stay
unavailable until the selection is resolved.

Use **Open** to apply a view. Under **Manage**, rename, duplicate or delete it.
**Replace with current filters** records the displayed dates as fixed dates.
**Import this browser’s saved view** copies a legacy selection only when you request it.
Notes and comparisons stay local. Starring a published dashboard saves the favorite to your
account. Previous browser favorites remain on that browser until removed.

## Team sharing

Editors and administrators can choose **Publish team view** and confirm the audience.
This publishes dates and selections to current members without sharing private notes.
**Copy team link** puts only opaque identifiers and the project path in the address.
Recipients must sign in. The link reuses the filtered-link sign-in flow. If session
storage is unavailable, reopen the link after signing in. **Save personal copy**
creates an independent private selection. Editors can revoke a team link in **Manage**.

For the API use `team: true` with `default: false`. Team views have a separate limit
of 50 per dashboard. A view cannot change its audience in place. Create a separate
copy instead. Team creation, edits and revocation are audited without field values.

## Reviewing a changed dashboard

Publishing a new revision pauses saved selections until someone checks them. The
publishing confirmation summarizes team views and any missing pages, broken
links or retired choices it detects. Editors cannot inspect other accounts’
personal selections. A stale default stops the initial open. Choose to inspect
the published defaults, then expand **My views** and **Manage**.

If the original selection remains compatible, review it and choose **Confirm
on new publication**. Otherwise choose valid replacements on the page, then
**Replace with current filters**. For a removed page, choose a new page and
use **Removed pages** to attach the selection there. Any replacement requires
confirmation. An invalid edit leaves the previous view unchanged.

## Member API

Use the authenticated project prefix `/api/v1/projects/{projectId}`. Service credentials,
demo sessions and anonymous access cannot use these routes.

| Action | Route |
| --- | --- |
| List visible selections | `GET /views?dashboard={dashboardId}` |
| Open against the current publication | `GET /views/{id}` |
| Create | `POST /views` |
| Edit or remove | `PUT /views/{id}` or `DELETE /views/{id}` with the current quoted `If-Match` |
| Retrieve favorite IDs | `GET /views/favorites` |
| Set a favorite | `POST /views/favorites?dashboard={dashboardId}&selected=true` or `false` |

The following example uses synthetic identifiers.

```json
{
  "dashboard": "11111111-1111-4111-8111-111111111111",
  "page": "22222222-2222-4222-8222-222222222222",
  "name": "Monthly review",
  "publication": 3,
  "default": true,
  "team": false,
  "selection": {
    "period": "fixed",
    "from": "2028-02-01",
    "to": "2028-03-01",
    "filters": [
      { "field": "33333333-3333-4333-8333-333333333333", "values": ["East", "West"] }
    ]
  }
}
```

Dates are half-open. Relative periods use `previousMonth` or `previousQuarter`.
The server recalculates both dates on read. Each view supports up to 731 days,
32 linked fields and 50 alternative values per field. Each account can store
50 personal views per dashboard. A stale revision returns 412. Reload before editing.

Migration 027 adds project-local preferences. Do not copy identity-bound preferences
when creating a private configuration copy. Preserve the installation database for rollback.

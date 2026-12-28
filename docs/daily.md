# Working with live data

**Project health** is available to editors and administrators. Review delivery times separately from
corrections and actual coverage. Use the affected dashboard links to inspect publications. Open a
failed receipt from its dataset. Administrators can select an active owner and an expected interval
in hours. Zero disables the check. Run the following in a scheduled monitor with a database role
allowed to read the view. Alert on nonzero exit and on a missing check. The query requires no page traffic.

```sh
psql -X -v ON_ERROR_STOP=1 -f src/Persistence/Operations/check-deliveries.sql
```

- **Review observations** filters by UTC date, exact dimension value or batch UUID. Edit up to 100
  non-key numbers, supply a reason and check the before and after table. Undo restores the previous
  rows together. If a selected row changed in the meantime, reload and reconcile it separately.
  Revising a field label on the dataset page leaves the machine code and existing metric snapshots intact.
- **Access review** lists project members, blocked accounts, last audited actions, grants, recent use,
  expiry and public exposure. Review selected subjects before revoking up to 100 grants together.
  The last audited change need not equal the last sign-in.
- **Publication history** in the designer compares saved layouts. Restore as a new draft, preview against
  today's observations, check the audience, then publish. Applied edits and layout moves are also saved
  in this tab when browser storage is available. Signing out clears that account's tab copies.
- **Save view** remembers the applied period and filters per page. Favorites sort first. Use Reset filters
  to return to the publication defaults and Forget view to remove the saved selection. The browser
  profile holds these preferences and personal notes. Avoid shared browser profiles for sensitive filters.
- **Details** on a chart shows its binding, effective filters and provenance. Download exports the returned
  points only. Import as text to keep exact decimal strings and quoted spreadsheet-safe values.
  For additive metrics compare the sum of the displayed groups with a supplied reference sum and threshold.
  The personal comparison is rounded for display and never changes the reported observations.

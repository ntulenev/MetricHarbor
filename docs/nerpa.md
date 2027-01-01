# Meet Nerpa

Nerpa is the little harbour seal in the **Guide** button. She explains the screen you’re using and points to controls. On a phone, look for her orange hat in the top bar.

![Nerpa pointing out how to read an interactive chart](screenshots/nerpa-day.png)

## Take a first tour

1. Sign in, open **Guide** and choose a project. Nerpa follows you into the project. Open a dashboard and use **Next tip** or **Back** to explore the controls.
2. Select **Show me** to bring the outlined item into view. Try the arrow keys on an interactive chart. Press Escape to dismiss the chart reading.
3. Choose **Info** on a widget to see which calculation and filters produced the value. The guide moves into the dialog. Close the dialog to resume your previous tip.
4. Open **Metrics → Preview**. Pick a date range and select **Calculate**. Nerpa changes her advice when results arrive. If the calculation fails, she shows how to retry.
5. Choose **Done** or **Close guide** to dismiss help. You can reopen it from the top bar. When help is open inside a dialog, Escape closes the guide first.

For a reproducible example, [load the sample projects](getting-started.md#load-the-demo-with-sql) and sign in as **reader**. Open **Online Store → Metrics**. Preview **Average volume** from 2028-02-01 until 2028-03-01, leaving the other controls unchanged. The result is **8.0 orders**.

![Nerpa greeting a successful calculation in the dark theme](screenshots/nerpa-result.png)

## Find help for another task

For a new project, open **Project setup** as a project administrator or editor.
Nerpa explains the progress summary and points to the next available task.
Open **Start from a metric** for tips on the version, filter and draft preview.
Administrators can open **Integrations → Check service access** for guidance on
checking the same reading in their own REST and MCP clients.
The checklist uses saved project data across sessions. It stores no private notes or tokens.

Use **Guide topic** outside a dialog to read ahead. This leaves your page, filters and drafts in place. Select **This page** to return to the current topic. **Show me** appears when the associated control is visible on the current screen.

| Task | Where to look |
| --- | --- |
| Find a favorite, explore a chart or check the source | [Dashboard controls](daily.md) |
| Read an edition, compare changes or export a report | [Report library](report-editions.md) |
| Configure a page or reuse a layout | [Report layouts](report-layouts.md) and [templates](templates.md) |
| Prepare data and validate changes | [Imports and migration](migrations.md) |
| Grant access or connect a service | [Accounts and integrations](access.md) |

## What changes as you work

Nerpa has seven poses. She waves, reads, looks through a magnifying glass, thinks, points, explains a chart and celebrates. With reduced motion enabled, the illustrations switch without the animated transition.

The guide follows the navigation available to your account. Readers see published content and analysis tips. Editors and administrators get additional guides for their tools. Public dashboard links have no workspace guide.

Tips and illustrations ship with the application. Nerpa uses the page, available controls and calculation status to choose a tip. She never submits a form, reads metric values or sends a question to an external service. The guide stays open while you navigate in the same workspace and starts closed after a reload.

<img src="screenshots/nerpa-phone.png" width="320" alt="The night theme on a phone with an outlined line chart above the guide">

[Back to MetricHarbor](../README.md)

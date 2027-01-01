/** @typedef {"wave"|"read"|"look"|"think"|"point"|"chart"|"cheer"} Pose */
/** @typedef {[pose:Pose,title:string,body:string,selector?:string]} Tip */
/** @type {Record<string,{name:string,tips:Tip[]}>} */
export const topics = {
  projects: {name:"Projects",tips:[
    ["wave","Welcome to the harbour","I’m Nerpa. Open a project and I’ll follow along. Use Show me to find a control, or pick a topic above to read ahead.","table tbody a"],
    ["look","Find your workspace","Search by project name. Check Your role in the results. Each project can give you different access.","#search"],
    ["point","Start with a dashboard","Open a project by name. Its landing page may take you straight to a dashboard. Use the menu to switch sections.","table tbody a"],
  ]},
  overview: {name:"Dashboards & favorites",tips:[
    ["wave","Choose a dashboard","Select a dashboard title to explore its pages. If the list is empty, check All dashboards or ask an editor to publish one.",".board-title a"],
    ["point","Keep a favorite","Use the star beside a dashboard, then switch to Favorites to see your list. Use the same star to remove it.",".favorite-toggle"],
    ["read","Find your list again","Favorites stays within this project. Check the message beside the switch to see whether your choices sync across devices.",".board-switch"],
  ]},
  "overview/setup": {name:"Project setup",tips:[
    ["read","See what’s ready","Each check uses the current project. Refresh progress after another team member makes a change.",".setup-progress"],
    ["point","Continue setup","Follow the next available step. If a project administrator needs to create a dataset, ask them to complete that step first.",".setup-step[data-next] a"],
    ["look","Review before publishing","Use the designer to check the period, units, filters and layout. Publishing is always a separate action.",".setup-step:last-child"],
  ]},
  starter: {name:"Start from a metric",tips:[
    ["point","Choose a version","Use a metric with at least one enabled dimension. Check the version and unit before continuing.","select[name=metric]"],
    ["chart","Choose a breakdown","The filter changes the KPI and trend. The bar chart compares all groups. After publishing, open a bar to see its daily readings.","select[name=dimension]"],
    ["look","Review the draft","Check the dates and preview both pages. Create the draft to edit the layout. Publish separately when ready.",".starter-options button.primary, .template-commit"],
  ]},
  accessCheck: {name:"Check service access",tips:[
    ["look","Check the scope","Choose a published version. Check which reader and writer grants include its dataset.","select[name=metric]"],
    ["point","Select a known sample","Choose the period and filters for a value you recognize. Calculate with your portal session.",".access-check button.primary"],
    ["chart","Check the reader","Use the generated requests in your clients with their own reader tokens. Compare the unit, value and version. Keep credentials out of the portal.","output"],
  ]},
  board: {name:"Reading a dashboard",tips:[
    ["look","Check the time window","Choose a period or open Filters. From includes the first day. Until excludes the end date. A fixed widget keeps its own dates.",".period-tools, #board-period, .report-bar button, .year-select"],
    ["point","Narrow the results","Choose a filter value and apply the selection. Check each widget’s labels for filters that only affect part of the page.","#board-period, .report-bar button"],
    ["chart","Explore the chart","Hover over a point for its value. On an interactive chart, focus the plot and try the arrow keys. View values opens a table.",".plot"],
    ["think","Isolate one series","When a legend has several buttons, select one to toggle that series. Hold Shift while selecting to isolate it.",".chart-key button"],
    ["read","Where did a value come from?","Open Info on a widget to inspect the metric, dates and filters. I’ll explain the details there.",".metric-info"],
    ["cheer","Take a closer look","Open Actions or the three dots. Compare checks totals against a reference when available. Download CSV saves the widget values.",".metric-more"],
  ]},
  metrics: {name:"Metric catalog",tips:[
    ["look","Find a metric","Search by name or key. Look at the unit, calculation and version before using a number. Readers can explore published metrics here.",".discovery"],
    ["read","See where it’s used","Expand Details below a metric name to find dashboards using that version. Older versions can still power published widgets.",".metric-usage summary"],
    ["point","Try a calculation","Select Preview beside a metric. I’ll walk you through a calculation that leaves the published dashboard unchanged.",".preview-metric"],
  ]},
  preview: {name:"Metric preview",tips:[
    ["think","Set a date range","Check the dates and time zone. To include a full month, use its first day and the first day of the next month.",".metric-pair"],
    ["point","Calculate a value","Choose a group or filter if available. Select Calculate to see the result here. These choices only affect your preview.","button.primary"],
  ]},
  result: {name:"Metric preview",tips:[
    ["cheer","Your preview is ready","Check the unit or read each group in the table. No observations means there is no data for this selection. That differs from a measured zero.","output"],
    ["look","Test another period","Change one date or filter, then calculate again. Close the preview to return to the same catalog or widget.",".metric-pair"],
  ]},
  info: {name:"Metric information",tips:[
    ["read","Read the definition","Check how the metric is calculated, which version supplied the value and what unit it uses.",".metric-facts"],
    ["look","Verify the scope","Check the period and applied filters here before comparing two widgets. A fixed period can explain a difference.",".metric-facts"],
  ]},
  retry: {name:"Check your selection",tips:[
    ["think","Let’s try again","Read the message below the calculation. Check the date range, filters or reference, then try again.","output"],
  ]},
  difference: {name:"Comparing totals",tips:[
    ["chart","Read the difference","A positive difference means the total is above the reference. If the reference is zero, use the absolute difference instead of a percentage.","output"],
    ["read","Remember a comparison","Enable Remember before comparing to keep your reference and optional private note in this browser.",".remember-comparison"],
  ]},
  compare: {name:"Comparing totals",tips:[
    ["chart","Check the total","The comparison uses the sum of the returned values. Check the dates and unit before choosing a reference.",".reading-total"],
    ["think","Pick a reference","Use a number for a known target or a compatible metric when available. Choose Compare to see the difference.",".compare-mode, button.primary"],
  ]},
  "overview/reports": {name:"Report library",tips:[
    ["look","Find a saved report","Search by page, dashboard, filter, view or ID. Use the date fields and additional filters to narrow the results.",".library-search input"],
    ["read","Check the selection","Look at the period and completeness before opening a result. An incomplete report may have missing readings.",".library-list a"],
    ["point","Open an edition","Open the report title to inspect values captured at that time. The live dashboard can have newer data.",".library-list a"],
    ["read","Track a decision","Editors can choose Follow-ups, filter by report edition and record a decision on one captured row. Assign an owner and due date after saving.",".follow-open"],
  ]},
  history: {name:"Report editions",tips:[
    ["read","Page history","Each edition records the page and its applied selection at capture time. Open an available edition to review those readings.",".report-list, table"],
    ["look","Check the scope","Look at the period, publication and filters when choosing between editions. An empty history means there’s no edition here for your account."],
  ]},
  edition: {name:"Reading an edition",tips:[
    ["read","Start with the capture","Open Edition details to verify the period and selection. These saved readings stay tied to the captured publication.",".edition-meta summary, .edition-info"],
    ["chart","Check for changes","Use the edition view buttons to see available comparisons. Check the baseline and any warnings before interpreting a change.",".edition-tabs"],
    ["point","Share the right view","Check which view is active before choosing an export. Review the exact values if a rounded number looks unchanged.",".edition-export"],
  ]},
  changes: {name:"Report comparisons",tips:[
    ["think","Check the baseline","Confirm which edition or current readings you are comparing with the capture. Different filters or definitions can affect the result.",".edition-picker, .edition-tabs"],
    ["chart","Read the differences","Check the summary and open the affected readings. Missing or unavailable values should never be counted as zero.",".change-summary, .edition-results"],
  ]},
  metricDraft: {name:"Build a metric",tips:[
    ["point","Choose the source","Select a dataset, calculation and unit. Enable the dimensions that readers will need for filters and breakdowns.","select[name=aggregation]"],
    ["chart","Test a small period","Set the dates and choose a breakdown. Check one familiar group. The preview filter only applies to this test.","select[name=breakdown]"],
    ["look","Review the result","Check the exact readings and units before saving. A zero is a measurement. Missing observations have no value.",".draft-reading"],
  ]},
  design: {name:"Design a dashboard",tips:[
    ["point","Build a draft","Start with one page and a metric. Choose its unit, time window and grouping before adjusting widget size.",".canvas"],
    ["look","Check the reader view","Save the draft and preview the layout at different screen sizes. Check chart legends and table visibility on a narrow screen.",".board-actions"],
    ["cheer","Publish when ready","Publishing changes what members can see. Check the audience and any approval notices first. Publication history keeps previous versions.",".board-actions"],
  ]},
  datasets: {name:"Datasets",tips:[
    ["read","Describe your records","Give the dataset a stable key. Choose field types that match your source and identify the fields used for dates and record identity.","form"],
    ["point","Plan the first import","Review the field names and types. Use Imports and migration to map a file to this dataset and validate the rows.","table"],
  ]},
  deliveries: {name:"Imports and migration",tips:[
    ["point","Map the file","Choose a destination and file, then map its columns. Check the date format and record keys before validating.",".work-fields"],
    ["look","Check the proposed changes","Review new, changed and unchanged counts. Fix rejected rows at the source. Confirm the delivery only after checking its impact.",".work-form"],
  ]},
  health: {name:"Project health",tips:[
    ["look","Trace a stale reading","Start with the affected metric or dataset. Compare the last delivery time with the period you expected to see.","table, .panel"],
    ["point","Check the delivery","Use Imports and migration to check the source and delivery outcome. Then verify the corrected period in Preview."],
  ]},
  members: {name:"Members",tips:[
    ["read","Check project access","Review the current members. Readers explore published content, editors maintain content and admins manage access and integrations.","table"],
    ["think","Choose the smallest role","Confirm the account and project before granting access. Keep an active administrator for the project.","form"],
  ]},
  settings: {name:"Project settings",tips:[
    ["think","Check the project defaults","Review the project name, URL and time zone. Time zone affects how dates are interpreted on dashboards.","form"],
    ["look","Check the audience","Review visitor access and approved publications before sharing a public link. Check what’s visible in a signed-out window."],
  ]},
  integrations: {name:"API & MCP access",tips:[
    ["read","Choose an integration","Create a service identity at your provider with the kind claim set to service. Enter its subject here and choose the narrowest profile for this client.","[name=subject]"],
    ["think","Limit access","Choose an expiry and allowed datasets. A Dashboard author can propose through /mcp/author. An editor or admin still reviews the proposal before publication.","[name=profile]"],
    ["chart","Compare the same reading","Open Check service access to choose a published metric. Run both generated requests with your reader account and compare the results.",".check-access"],
    ["look","Review old grants","Check existing grants and revoke unused access. Keep service tokens in a secret store, out of URLs and screenshots.","table"],
  ]},
  backups: {name:"Backups",tips:[
    ["read","Before a change","Check the source project and backup date. Keep a recoverable copy outside the application before a migration.",".panel"],
    ["think","Review the destination","Verify the destination and the proposed changes before restoring. Test recovery in an isolated project first."],
  ]},
  audit: {name:"Audit log",tips:[
    ["look","Find an action","Search for an action or object ID. The date fields use UTC and the end date is exclusive.","#log"],
    ["read","Check the outcome","Match the actor, channel and object with the result. A recorded attempt can have a refused outcome.","table"],
  ]},
  admin: {name:"Portal administration",tips:[
    ["point","Set up a project","Choose a clear name, address and first administrator. After creation, use Members to assign project access.","form"],
    ["think","Check the scope","Portal account changes can affect access across projects. Use Members for a change limited to one project.","table"],
  ]},
  updates: {name:"Report updates",tips:[
    ["read","Catch up on reports","Subscribe to see new published editions here. This choice applies to your account in this project.",".report-list button[aria-pressed]"],
    ["look","Read an update","Open an update to review its saved readings. Use Reports to find other editions for the same period.",".report-list a"],
  ]},
  templates: {name:"Dashboard templates",tips:[
    ["read","Start from a template","Match each required metric with a compatible metric in this project. Check the draft before publishing.","form"],
  ]},
  proposals: {name:"Dashboard proposals",tips:[
    ["look","Review a proposal","Check the proposed metrics and preview their readings. Accepting a proposal creates a draft. Publish it separately when ready.",".panel"],
  ]},
};

/** Build the guide from the destinations offered by the portal for this project.
 * @param {string[]} paths @param {boolean} portal @param {boolean} active */
export function guideTopics(paths, portal, active) {
  const keys = ["projects"];
  if (portal) keys.push("admin");
  for (const path of paths) {
    if (!active && !["overview","metrics","members","audit"].includes(path)) continue;
    if (Object.hasOwn(topics,path)) keys.push(path);
    if (path === "overview") keys.push("board");
    if (path === "overview/setup") keys.push("starter");
    if (path === "integrations") keys.push("accessCheck");
    if (path === "overview/reports") keys.push("updates");
    if (path === "datasets") keys.push("metricDraft","design","templates","proposals");
  }
  return keys;
}

/** @param {string} page @param {string} id @param {boolean} admin @param {string[]} keys @param {string} [sub] */
export function pageTopic(page,id,admin,keys,sub) {
  let topic = admin ? "admin" : page;
  if(topic==="metrics" && id && keys.includes("metricDraft"))topic="metricDraft";
  if (topic === "overview" && id) {
    if (id === "setup" && sub==="starter") topic="starter";
    else if (id === "reports" || id === "setup") topic = "overview/" + id;
    else if (id === "report-updates") topic = "updates";
    else topic = ["templates","proposals"].includes(id) ? id : "board";
  }
  return keys.includes(topic) ? topic : keys.includes("overview") ? "overview" : "projects";
}

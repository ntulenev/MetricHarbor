/** @param {string|undefined} role @param {boolean} archived @param {boolean} visitor @param {boolean} demo */
export function canSetUp(role,archived,visitor,demo){
  return !archived && !visitor && !demo && (role === "admin" || role === "editor");
}

/** These are independent project milestones, not a claim that one data source feeds every widget.
 * @param {{admin:boolean,datasets:{id?:string,first?:string|null}[],metric:boolean,draft?:string,published:boolean}} state */
export function setupProgress({admin,datasets,metric,draft,published}){
  const schema = datasets.length > 0;
  const destination=datasets.length===1&&datasets[0].id?"deliveries/"+datasets[0].id:"deliveries";
  const rows = datasets.some(source=>!!source.first);
  const design = !!draft || published;
  const tasks = [
    {title:"Define a dataset",done:schema,
      detail:schema ? "An active dataset is available." : admin ?
        "Choose a time zone, field types and the keys that identify each observation." :
        "Ask a project administrator to create the first dataset. You can then import observations.",
      action:schema ? "View datasets" : "Define dataset",path:schema ? "datasets" : admin ? "datasets/new" : ""},
    {title:"Load observations",done:rows,
      detail:rows ? "At least one active dataset contains observations." :
        "Map a CSV file and check the proposed changes before confirming the import.",
      action:rows ? "Check coverage" : "Import a file",path:rows ? "health" : schema ? destination : ""},
    {title:"Create a metric",done:metric,
      detail:metric ? "Open the catalog to check the calculation, unit and preview." :
        "Choose a field, calculation and unit. Test the result for a period with data.",
      action:metric ? "View metrics" : "Define metric",path:metric ? "metrics" : schema ? "metrics/new/guided" : ""},
    {title:"Build a dashboard",done:design,
      detail:design ? "A dashboard exists. Check the draft layout on large and small screens." :
        "Create a draft with an overview and a detail page, or reuse a template.",
      action:design ? "View dashboards" : "Start a draft",path:design ? "overview" : metric ? "overview/setup/starter" : ""},
    {title:"Publish for readers",done:published,
      detail:published ? "A dashboard has been published. Review what your readers can see." :
        "Preview the draft as a viewer and check filters, labels and units before publishing.",
      action:published ? "Open dashboards" : "Review draft",path:published ? "overview" : draft ? "design/"+draft : ""},
  ];
  return {tasks,completed:tasks.filter(task=>task.done).length,next:tasks.find(task=>!task.done)};
}

/** @import {Item} from "./ui.js" */

/** A project revision alone does not identify every publication in the preview.
 * @param {Item} preview @param {Item} current */
function unchanged(preview,current){
  const revisions=new Map(current.dashboards.map((/** @type {Item} */ d)=>[d.dashboard,d.revision]));
  return preview.revision===current.revision&&preview.enabled===current.enabled&&
    preview.dashboards.length===revisions.size&&
    preview.dashboards.every((/** @type {Item} */ d)=>revisions.get(d.dashboard)===d.revision);
}

/** Generate prompts for operator review. Only the server inventory provides publication facts.
 * @param {Item} project @param {Item} preview @param {Set<string>} selected @param {Item} current */
export function sharingWorksheet(project,preview,selected,current){
  if(project.role!=="admin"||!unchanged(preview,current))
    throw Error("The sharing inventory changed or access ended. Refresh and review the current publications.");
  const columns=["Project","Project ID","Project revision","Sharing enabled","Old route type",
    "Consumer","Owner","Decision","Replacement or retirement","Validation status","Evidence reference",
    "Verification step","Dashboard","Dashboard ID","Publication revision","Proposed inclusion",
    "Widgets","Metric versions","Record links","Linked dashboard IDs","Missing from proposal"];
  /** @type {unknown[][]} */
  const rows=[columns];
  const known=new Set(current.dashboards.map((/** @type {Item} */ d)=>d.dashboard));
  /** @param {string} route @param {string} step @param {Item} [board] */
  function add(route,step,board){
    const missing=board?.targets.filter((/** @type {string} */ id)=>!known.has(id)||!selected.has(id));
    rows.push([project.name,project.id,current.revision,current.enabled,route,"Unknown","Unassigned",
      "Pending","","Unverified","",step,board?.name,board?.dashboard,board?.revision,
      board?selected.has(board.dashboard):"",board?.widgets,board?.metrics,board?.records,
      board?.targets.join(" "),missing?.join(" ")]);
  }
  add("Visitor bookmarks","Confirm old addresses fail and distribute approved links privately.");
  add("Embeds and reverse proxies","Check deployment owners, route rules and cached responses.");
  add("Public v1 project and dashboard list","Verify discovery only returns approved revisions.");
  add("Public v1 metric list","Verify discovery within an approved dashboard.");
  add("Public v1 metric values","Use an approved widget or require authenticated access.");
  add("PUT /anonymous-viewer","Replace project-wide enablement with approval of specific revisions.");
  add("Unknown or unlogged clients","Reconcile with operators, integration owners and available access records.");
  for(const board of current.dashboards){
    add("Public v1 dashboard","Check the proposed visitor layout or confirm retirement.",board);
    if(board.widgets)add("Public v1 widget data","Compare allowed values, filters, date ranges and CSV.",board);
    if(board.records)add("Record links","Require authentication or retire the dependency.",board);
    if(board.targets.length)add("Cross-dashboard links","Check both approved revisions or remove the link.",board);
  }
  return rows;
}

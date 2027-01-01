/** @import {Item} from "./ui.js" */

/** @param {Item} project @param {Item} grant @param {Item[]} datasets @param {string} origin @param {number} [now] */
export function writerContract(project,grant,datasets,origin,now=Date.now()){
  const sets=datasets.filter(d=>!d.archived&&grant.datasets.includes(d.id));
  if(!sets.length||project.archived||grant.revoked||!(Date.parse(grant.expires)>now)||grant.profile!=="writer")
    throw Error("Refresh Integrations and select an active writer with live datasets.");
  return {
    project:project.id,subject:grant.subject,expires:grant.expires,
    authentication:"Use separate short-lived bearer tokens for REST and MCP. Never put tokens in this file.",
    mcp:{endpoint:origin+"/mcp/admin",arguments:{projectId:project.id},tools:["get_dataset_schema","validate_batch","upsert_rows","get_import_status"]},
    workflow:["Confirm the project and read the current schema before every run.",
      "Use UTC observedAt. Keep row keys unique. Split into batches of at most 1000 rows.",
      "Validate each batch first. Stop and report rejected rows or review requests to the team lead.",
      "More than 25 changed rows require human review. Unchanged rows do not count.",
      "Record a UUID per batch. Submit the same payload. Reconcile status, counts and coverage.",
      "Keep the source row and distinct key counts alongside batch IDs. Count unchanged inputs as accepted.",
      "Report failed validation separately to the lead with project, dataset, run, batch and error code. Omit row values.",
      "Resolve outstanding receipts before grant rotation. Ask a lead to check earlier grants.",
      "For an uncertain result check status and retry the identical batch with its original UUID.",
      "After correcting rejected data assign a new UUID. Never split batches to bypass review."],
    datasets:sets.map(d=>{
      const schema=origin+"/api/v1/projects/"+project.id+"/datasets/"+d.id;
      return {id:d.id,key:d.key,name:d.name,schemaVersion:d.version,timeZone:d.timeZone,grain:d.grain,
        rest:{schema,validate:schema+"/imports/validate",submit:schema+"/imports",status:schema+"/imports/{batchId}"},
        fields:d.fields.map((/** @type {Item} */ f)=>({key:f.key,type:f.type,required:f.required,keyPart:f.keyPart,allowed:f.allowed}))};
    })
  };
}

import {projectPath} from "./routes.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} project @param {Item} grant @param {Item[]} datasets @param {string} origin @param {number} [now] */
export function writerContract(project,grant,datasets,origin,now=Date.now()){
  const sets=datasets.filter(d=>!d.archived&&grant.datasets.includes(d.id));
  if(!sets.length||project.archived||grant.revoked||!(Date.parse(grant.expires)>now)||grant.profile!=="writer")
    throw Error("Refresh Integrations and select an active writer with live datasets.");
  return {
    project:project.id,grantId:grant.id,subject:grant.subject,expires:grant.expires,
    authentication:"Use separate short-lived bearer tokens for REST and MCP. Never put tokens in this file.",
    delivery:{maxRows:1000,maxAutomatedChanges:25,reviewUnexpectedChanges:true,
      observedAt:"UTC with a literal Z and zero to six fractional digits",
      rest:{modes:["append","upsert"],defaultMode:"upsert",queryOptions:false,
        example:{batchId:"00000000-0000-4000-8000-000000000001",schemaVersion:1,mode:"append",
          rows:[{observedAt:"2028-02-29T12:00:00.123456Z",quantity:1}]}},
      exampleUse:"Replace the example ID, schema version and row fields with values for this delivery."},
    mcp:{modes:["upsert"],endpoint:origin+"/mcp/admin",arguments:{projectId:project.id},tools:["get_dataset_schema","validate_batch","upsert_rows","get_import_status"]},
    replacement:{semantics:"fullRow",missingOptional:"clear",
      example:{original:{quantity:5,notes:"Keep"},retain:{quantity:6,notes:"Keep"},clear:{quantity:6,notes:null}},
      exampleUse:"Illustrative fields only. Include the same observedAt and every key field for each correction."},
    validation:{forecast:"Current counts for an unsent batch.",receipt:"Recorded counts. Reconcile by batch ID.",
      version:"Compare currentSchemaVersion to schemaVersion before submitting."},
    validationFailure:{
      receipt:false,
      fields:["projectId","datasetId","schemaVersion","runId","batchId","sourceRows","distinctKeys","code"],
      deduplicateBy:["projectId","datasetId","runId"],
      action:"Notify the lead once per dataset and run. Use the manual review URL. Never submit to create a refusal."
    },
    workflow:["Confirm the project and read the current schema before every run.",
      "Match batchId and actor to your batch and grantId. Check expected inserts, updates and unchanged counts.",
      "Agree append or upsert with the lead. Append requires REST. Set mode explicitly in the REST body.",
      "Use only the validation endpoint or validate_batch for a preview. Never put options in the URL.",
      "Only validationBasis forecast predicts changes. For receipt, check status and reconcile the prior run.",
      "Stop on unexpected updates, schema changes or count differences. Never send mode to an MCP tool.",
      "Use UTC observedAt. Keep row keys unique. Split into batches of at most 1000 rows.",
      "Upsert replaces the full row. Include unchanged values. Omission and null clear optional fields. Empty text is distinct.",
      "Stop if the complete replacement row is unavailable. Check every intended clear before submitting.",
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
      const manualReview=origin+projectPath(project.slug,"deliveries/"+d.id);
      return {manualReview,id:d.id,key:d.key,name:d.name,schemaVersion:d.version,timeZone:d.timeZone,grain:d.grain,
        rest:{schema,validate:schema+"/imports/validate",submit:schema+"/imports",status:schema+"/imports/{batchId}"},
        fields:d.fields.map((/** @type {Item} */ f)=>({key:f.key,type:f.type,required:f.required,keyPart:f.keyPart,allowed:f.allowed}))};
    })
  };
}

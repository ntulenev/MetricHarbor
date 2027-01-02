// Offline example for the agent. Use a trusted writer export and a plan prepared
// before validation. Keep the payload immutable and obtain tokens separately.
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const count = value => Number.isSafeInteger(value) && value >= 0;

function checkBatch(kit, plan, result, now) {
  const dataset = kit.datasets.find(d => d.id === plan.datasetId);
  if (!dataset || !kit.grantId || kit.project !== plan.projectId || !(Date.parse(kit.expires) > now))
    return "refresh_instructions";
  if (!uuid.test(plan.batchId) || !Number.isSafeInteger(plan.schemaVersion) || plan.schemaVersion < 1 ||
      !count(plan.sourceRows) || !plan.sourceRows || plan.sourceRows > kit.delivery.maxRows ||
      plan.distinctKeys !== plan.sourceRows || !count(plan.inserts) || !count(plan.updates) ||
      plan.inserts + plan.updates > plan.sourceRows)
    return "check_manifest";
  if (!result || result.batchId !== plan.batchId || result.actor !== kit.grantId ||
      result.schemaVersion !== plan.schemaVersion)
    return "check_identity";
  if (result.rejected !== 0 || result.inputCountKnown !== true ||
      result.inserted !== plan.inserts || result.updated !== plan.updates ||
      result.unchanged !== plan.sourceRows - plan.inserts - plan.updates)
    return "check_counts";
}

// Use the decoded REST validation response or MCP validate_batch structuredContent.
export function reviewValidation(kit, plan, result, now = Date.now()) {
  if (result?.status !== "valid") return {action:"review", reason:"validation_failed"};
  const problem = checkBatch(kit, plan, result, now);
  if (problem) return {action:"review", reason:problem};
  if (result.validationBasis === "receipt") return {action:"check_status"};
  if (result.validationBasis !== "forecast" || result.currentSchemaVersion !== plan.schemaVersion ||
      kit.datasets.find(d => d.id === plan.datasetId).schemaVersion !== plan.schemaVersion)
    return {action:"review", reason:"refresh_schema"};
  const modes = plan.transport === "rest" ? kit.delivery.rest.modes :
    plan.transport === "mcp" ? kit.mcp.modes : [];
  if (!modes.includes(plan.mode) || (plan.mode === "append" && plan.inserts !== plan.sourceRows) ||
      plan.updates > kit.delivery.maxAutomatedChanges)
    return {action:"review", reason:"check_write_policy"};
  return {action:"submit"};
}

// Use a submission receipt or the status endpoint for this same project and dataset.
export function reviewReceipt(kit, plan, result, now = Date.now()) {
  if (result?.status !== "accepted") return {action:"review", reason:"check_status"};
  const problem = checkBatch(kit, plan, result, now);
  return problem ? {action:"review", reason:problem} : {action:"counts_match"};
}

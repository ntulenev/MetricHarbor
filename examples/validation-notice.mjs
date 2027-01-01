// Use the downloaded grant contract. Keep delivery data and credentials in the agent.
export function validationNotice(kit, failure) {
  const {datasetId, schemaVersion, runId, batchId, sourceRows, distinctKeys, code} = failure;
  const set = kit.datasets.find(d => d.id === datasetId);
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  if (!set || !uuid.test(runId) || !uuid.test(batchId) ||
      !Number.isSafeInteger(schemaVersion) || schemaVersion < 1 ||
      !Number.isSafeInteger(sourceRows) || !Number.isSafeInteger(distinctKeys) ||
      distinctKeys < 0 || distinctKeys > sourceRows)
    throw Error("Check the run manifest and writer grant.");
  const allowed = new Set(["review_required","schema_conflict","invalid_field_type","required_field",
    "unknown_field","not_allowed","duplicate_key","batch_conflict","too_large","invalid_request"]);
  const report = {projectId:kit.project, datasetId, schemaVersion, runId, batchId, sourceRows, distinctKeys,
    code:allowed.has(code) ? code : "validation_failed"};
  return {key:kit.validationFailure.deduplicateBy.map(k=>report[k]).join("/"), report,
    manualReview:set.manualReview};
}

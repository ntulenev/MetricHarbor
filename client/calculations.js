/** @import {Item} from "./ui.js" */
/** @type {Record<string,string>} */
export const names={
  sum:"Sum",countRows:"Row count",countDistinct:"Distinct count",avg:"Average",weightedAvg:"Weighted average",
  min:"Minimum",max:"Maximum",last:"Last value",median:"Median (P50)",p50:"P50",p75:"P75",p90:"P90",
  p95:"P95",p99:"P99",countIf:"Count if",sumIf:"Sum if",percentOfTotal:"Percent of total",
  ratioOfSums:"Ratio of sums",prepared:"Prepared value"
};

/** @param {string} kind */
export const conditional=kind=>kind==="sumIf"||kind==="countIf";
/** @param {string} kind */
export const countsRows=kind=>kind==="countIf"||kind==="countRows";
/** @param {string} kind @param {Item} value */
export function accepts(kind,value){
  if(countsRows(kind))return true;
  if(kind==="countDistinct")return !value.prepared;
  return value.type==="number"&&(!value.prepared||kind==="prepared");
}

/** @param {string} kind @param {Item[]} fields */
export function possible(kind,fields){
  if(kind==="countRows")return true;
  if(kind==="countIf")return fields.some(f=>!f.prepared);
  return fields.filter(f=>accepts(kind,f)).length>=(["weightedAvg","ratioOfSums"].includes(kind)?2:1);
}

/** @param {Record<string,string>} data */
export function calculationInputs(data){
  const kind=data.aggregation;
  return {
    valueField:countsRows(kind)?null:data.valueField,
    denominatorField:kind==="ratioOfSums"?data.denominatorField:null,
    weightField:kind==="weightedAvg"?data.weightField:null,
    condition:conditional(kind)?{field:data.conditionField,equalsValue:data.equalsValue}:null
  };
}

/** @param {string} kind */
export function calculationHelp(kind){
  if(kind==="percentOfTotal")return "Share of the filtered sum in each period. Group by a dimension to compare shares.";
  if(kind==="weightedAvg")return "Only complete pairs contribute. Weights must be non-negative. Zero total weight gives no result.";
  if(kind==="ratioOfSums")return "Sum complete pairs, divide the totals and multiply by 100. A zero denominator gives no result.";
  if(kind==="countDistinct")return "Count each non-null value once per group and period.";
  if(kind==="median"||/^p[0-9]+$/.test(kind))return "Linear interpolation between sorted observations. Missing values are excluded.";
  if(conditional(kind))return "Apply this exact match within the selected period and filters.";
  if(kind==="prepared")return "Each group must have exactly one reported value.";
  return "";
}

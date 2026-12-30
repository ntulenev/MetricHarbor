import {Decimal} from "decimal.js";

const Reading=Decimal.clone({precision:40});

/** @param {Item} point */
export const readingNumber=point=>new Reading(point.exactValue??point.value);

/** @import {Item} from "./ui.js" */
/** @type {Record<string,string>} */
export const names={
  sum:"Sum",countRows:"Row count",countDistinct:"Distinct count",avg:"Average",weightedAvg:"Weighted average",
  min:"Minimum",max:"Maximum",last:"Last value",median:"Median (P50)",p50:"P50",p75:"P75",p90:"P90",
  p95:"P95",p99:"P99",countIf:"Count if",sumIf:"Sum if",percentOfTotal:"Percent of total",
  ratioOfSums:"Ratio of sums",prepared:"Prepared value"
};

/** @param {string} kind */
export const isAdditive=kind=>["sum","countRows","sumIf","countIf"].includes(kind);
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
  if(kind==="sum")return "Add the reported numbers in each period and group. Missing values are skipped.";
  if(kind==="countRows")return "Count all matching observations, including rows with missing values.";
  if(kind==="avg")return "Divide the sum of reported numbers by the number of non-missing values.";
  if(kind==="min")return "Use the smallest non-missing value in each period and group.";
  if(kind==="max")return "Use the largest non-missing value in each period and group.";
  if(kind==="last")return "Use the final observation in each period and group.";
  if(kind==="percentOfTotal")return "Divide each group sum by the filtered period sum and multiply by 100. A zero total gives no result.";
  if(kind==="weightedAvg")return "Only complete pairs contribute. Weights must be non-negative. Zero total weight gives no result.";
  if(kind==="ratioOfSums")return "Sum complete pairs, divide the totals and multiply by 100. A zero denominator gives no result.";
  if(kind==="countDistinct")return "Count each non-null value once per group and period.";
  if(kind==="median"||/^p[0-9]+$/.test(kind))return "Linear interpolation between sorted observations. Missing values are excluded.";
  if(conditional(kind))return "Apply this exact match within the selected period and filters.";
  if(kind==="prepared")return "Each group must have exactly one reported value.";
  return "";
}

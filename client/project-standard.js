import {parseTemplate} from "./template-map.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} source */
export function schemaSpec(source){
  return {key:source.key,name:source.name,timeZone:source.timeZone,grain:source.grain,
    fields:source.fields.map((/** @type {Item} */ f)=>({key:f.key,name:f.name,type:f.type,required:f.required,
      keyPart:f.keyPart,allowed:f.allowed||[],prepared:!!f.prepared}))};
}

/** @param {Item} source */
export function metricSpec(source){
  return {key:source.key,name:source.name,unit:source.unit,category:source.category??null,
    description:source.description??"",aggregation:source.aggregation,precision:source.precision,
    dimensions:source.dimensions,valueField:source.valueField??null,denominatorField:source.denominatorField??null,
    weightField:source.weightField??null,condition:source.condition??null,goal:source.goal??null,
    freshnessHours:source.freshnessHours??null};
}

/** @param {Item} input */
export function standard(input){
  if(input.format!=="project-standard/1"||!/^\d+\.\d+\.\d+$/.test(input.version)||
    typeof input.name!=="string"||!input.name.trim()||input.name.length>100)
    throw Error("Choose a named project standard with a three-part version.");
  for(const rows of [input.schemas,input.metrics,input.layouts])
    if(!Array.isArray(rows)||rows.length>200)throw Error("Choose at most 200 definitions per section.");
  for(const rows of [input.schemas,input.metrics]){
    const keys=new Set();
    for(const row of rows){
      if(typeof row.key!=="string"||!/^[a-z][a-z0-9_]{0,63}$/.test(row.key)||keys.has(row.key))throw Error("Check duplicate or invalid keys.");
      keys.add(row.key);
    }
  }
  const schemas=input.schemas.map(schemaSpec);
  const metrics=input.metrics.map((/** @type {Item} */ m)=>{
    if(!schemas.some((/** @type {Item} */ s)=>s.key===m.dataset)||!Number.isInteger(m.pin)||m.pin<1)
      throw Error("Each calculation needs its schema and pinned source version.");
    return {...metricSpec(m),dataset:m.dataset,pin:m.pin};
  });
  const layouts=input.layouts.map((/** @type {Item} */ l)=>{
    if(!Number.isInteger(l.publication)||l.publication<1)throw Error("Missing layout revision.");
    return {publication:l.publication,template:parseTemplate(JSON.stringify(l.template))};
  });
  if(!schemas.length&&!layouts.length)throw Error("Choose at least one source or layout.");
  return {name:input.name,version:input.version,format:input.format,schemas,metrics,layouts};
}

import {schemaSpec,metricSpec} from "./project-standard.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} standard @param {Item[]} datasets @param {Item[]} metrics */
export function changes(standard,datasets,metrics){
  const schemas=/** @type {Item[]} */(standard.schemas).map(spec=>{
    const current=datasets.find(s=>s.key===spec.key);
    const before=current?schemaSpec(current):null;
    const state=!current?"Create":current.archived||JSON.stringify(before)!==JSON.stringify(spec)?"Conflict":"Matched";
    return {spec,state,current,before};
  });
  const calculations=/** @type {Item[]} */(standard.metrics).map(m=>{
    const {dataset,pin,...spec}=m;
    const source=schemas.find(s=>s.spec.key===dataset);
    const current=metrics.filter(x=>x.key===spec.key).sort((a,b)=>b.version-a.version)[0];
    const before=current?metricSpec(current):null;
    const state=!source||source.state==="Conflict"||current&&source.current?.id!==current.schema.id?"Conflict":
      !source.current?"Needs dataset":!current?"Create":
      JSON.stringify(before)===JSON.stringify(spec)?"Matched":"New version";
    const versionMismatch=state==="Matched"&&current?.version!==pin;
    return {spec,state,dataset,pin,before,current,versionMismatch,source:source?.current};
  });
  return {schemas,calculations};
}

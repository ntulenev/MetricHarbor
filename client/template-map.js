/** @import {Item} from "./ui.js" */

/** @param {Item} template @returns {Item[]} */
export function templateWidgets(template){
  return template.pages.flatMap((/** @type {Item} */ page)=>page.sections.flatMap(
    (/** @type {Item} */ section)=>section.widgets));
}

/** @param {string} text @returns {Item} */
export function parseTemplate(text){
  try{
    const t=JSON.parse(text);
    if(!t?.id||!t.name||!Array.isArray(t.pages)||!t.pages.length||!Array.isArray(t.metrics)||!t.metrics.length||
      t.metrics.some((/** @type {Item} */ m)=>!m.name||!m.key||!m.unit||!m.grain||!m.aggregation||
        !Array.isArray(m.fields)||m.fields.some((/** @type {Item} */ f)=>!f.name||!f.type||!f.key))||
      !t.pages[t.start]||t.pages.some((/** @type {Item} */ p)=>!p.name||!Array.isArray(p.sections)||
        p.sections.some((/** @type {Item} */ s)=>!s.name||!Array.isArray(s.widgets))))throw Error();
    const widgets=templateWidgets(t);
    if(!widgets.length||widgets.some(w=>!Number.isInteger(w.metric)||!t.metrics[w.metric]||!w.title||
      (w.type==="dualAxis")!==(w.rightMetric!=null)||w.rightMetric!=null&&
      (!Number.isInteger(w.rightMetric)||!t.metrics[w.rightMetric])||!w.layout||w.detailPage!=null&&!t.pages[w.detailPage]))throw Error();
    return t;
  }catch{
    throw Error("Choose a valid MetricHarbor dashboard template.");
  }
}

/** @param {Item} requirement @param {Item|undefined} metric */
export function mismatches(requirement,metric){
  if(!metric)return ["Choose a destination metric version."];
  const errors=[];
  if(requirement.unit!==metric.unit)errors.push("Unit must be "+requirement.unit+".");
  if(requirement.aggregation!==metric.aggregation)errors.push("Calculation must be "+requirement.aggregation+".");
  if(requirement.grain!==metric.schema.grain)errors.push("Grain must be "+requirement.grain+".");
  if(requirement.goal&&!metric.goal)errors.push("A destination target is required.");
  return errors;
}

/** @param {Item} metric @param {Item} f @returns {Item[]} */
export function compatibleFields(metric,f){
  return metric.schema.fields.filter((/** @type {Item} */ item)=>
    metric.dimensions.includes(item.key)&&item.type===f.type);
}

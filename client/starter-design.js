/** @import {Item} from "./ui.js" */
const maxTitle=160;

/** @param {Item} metric @returns {Item[]} */
export function starterDimensions(metric){
  return metric.schema.fields.filter((/** @type {Item} */ field)=>metric.dimensions.includes(field.key));
}

/** Pin every widget to one explicit version. The template service validates, previews and
 * atomically installs the draft with new page, section and widget identities.
 * @param {Item} metric @param {{name:string,dimension:string,from:string,to:string}} input
 * @param {string} templateId */
export function starterPlan(metric,{name,dimension,from,to},templateId){
  const field=starterDimensions(metric).find(f=>f.id===dimension);
  if(!field)throw Error("Choose an allowed dimension for the breakdown.");
  if(!from||!to||from>=to)throw Error("Choose a start date before the exclusive end date.");
  if(!name.trim())throw Error("Enter a dashboard name.");
  const {key,unit,aggregation,id,version,schema}=metric;
  const filter=field.key;
  const breakdownTitle="Breakdown by "+field.name;
  const overview=[
    {metric:0,type:"kpi",interval:"total",title:metric.name,filter,
      layout:{x:0,y:0,width:4,height:6},showGoal:!!metric.goal},
    {metric:0,type:"line",interval:"day",title:"Daily trend",filter,
      layout:{x:4,y:0,width:8,height:6}},
    {metric:0,type:"bar",interval:"total",title:breakdownTitle.length>maxTitle?field.name:breakdownTitle,
      groupBy:filter,detailPage:1,
      layout:{x:0,y:6,width:12,height:7}}
  ];
  const detail=[
    {metric:0,type:"table",interval:"day",title:"Daily readings",filter,groupBy:filter,
      layout:{x:0,y:0,width:12,height:8}}
  ];
  const pages=[
    {name:"Overview",subtitle:"The filter applies to the KPI and trend. Open a bar for its daily readings.",
      sections:[{name:"Summary",widgets:overview}]},
    {name:"Details",sections:[{name:"Daily breakdown",widgets:detail}]}
  ];
  return {
    name:name.trim(),bindings:[{id,version,fields:[dimension]}],
    widgets:[...overview,...detail].map(()=>({localValue:null,detail:null})),
    template:{id:templateId,name:"Metric overview",start:0,from,to,pages,
      metrics:[{key,name:metric.name,unit,aggregation,grain:schema.grain,goal:metric.goal??null,
        fields:[{key:filter,name:field.name,type:field.type}]}]}
  };
}

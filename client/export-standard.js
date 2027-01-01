import {html,all,submit,field} from "./ui.js";
import {standard} from "./project-standard.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx */
export async function exportStandard(ctx){
  const [datasets,metrics,boards]=await Promise.all([all(ctx.api,"/datasets"),all(ctx.api,"/metrics"),
    all(ctx.api,"/dashboards")]);
  const active=datasets.filter(d=>!d.archived);
  return html`<details class="panel work-form">
    <summary>Export a versioned project standard</summary>
    <p>Include selected schemas, their latest calculations and published layouts. Check descriptions,
      categories, goals, allowed values and conditions for private information before sharing.</p>
    <form class="work-form" @submit=${submit(ctx,async(values,form)=>{
      const selected=new FormData(form);
      const schemas=active.filter(d=>selected.getAll("dataset").includes(d.id));
      const definitions=metrics.filter(m=>schemas.some(s=>s.id===m.schema.id)&&
        !metrics.some(other=>other.key===m.key&&other.version>m.version))
        .map(m=>({...m,dataset:m.schema.key,pin:m.version}));
      const layouts=[];
      for(const board of boards.filter(b=>selected.getAll("board").includes(b.id))){
        const template=await ctx.api("/dashboards/"+board.id+"/template?publication="+board.revision);
        layouts.push({template,publication:board.revision});
      }
      const kit=standard({format:"project-standard/1",name:values.name,version:values.version,schemas,
        metrics:definitions,layouts});
      const blob=new Blob([JSON.stringify(kit,null,2)],{type:"application/json"});
      if(blob.size>2*1024*1024)throw Error("Choose fewer definitions to stay within 2 MB.");
      if(ctx.signal.aborted)return;
      const link=document.createElement("a");
      link.download="standard-"+kit.version+".json";
      link.href=URL.createObjectURL(blob);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    })}>
      <div class="row">${field("Standard name","name")}${field("Standard version","version","1.0.0")}</div>
      <fieldset><legend>Schemas and metrics</legend>${active.map(d=>html`<label>
        <input type="checkbox" name="dataset" value=${d.id}>${d.name} · v${d.version}</label>`)}</fieldset>
      <fieldset><legend>Published layouts</legend>${boards.map(b=>html`<label>
        <input type="checkbox" name="board" value=${b.id}>${b.design.name} · r${b.revision}</label>`)}</fieldset>
      <button>Download standard</button>
    </form>
  </details>`;
}

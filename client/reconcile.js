import {html,submit,date} from "./ui.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item} schema */
export function reconcile(ctx,schema){
  return html`<details class="panel work-form">
    <summary>Reconcile a delivery</summary>
    <p>Paste up to 50 batch IDs from one run. Each ID counts once. Compare accepted rows with the source.</p>
    <form class="work-form" @submit=${submit(ctx,async(values,form)=>{
      const output=/** @type {HTMLElement} */(form.querySelector("output"));
      output.textContent="";
      const ids=[...new Set(values.batches.toLowerCase().trim().split(/[\s,]+/))];
      if(ids.length>50||ids.some(id=>!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/).test(id)))
        throw Error("Enter 1 to 50 full batch IDs.");
      output.textContent="Checking receipts…";
      const results=/** @type {Item[]} */([]);
      const lines=[];
      for(const id of ids){
        if(ctx.signal.aborted)return;
        try{
          const item=await ctx.api("/datasets/"+schema.id+"/imports/"+id);
          results.push(item);
          lines.push(id+" · "+item.status+" · "+item.actor+" · "+date(item.at));
        }catch(error){
          if(/** @type {Item} */(error).status!==404){output.textContent="Check failed. Refresh to retry.";throw error;}
          lines.push(id+" · no receipt");
        }
      }
      const accepted=results.filter(r=>r.status==="accepted");
      const count=accepted.reduce((total,r)=>total+r.inserted+r.updated+(r.unchanged??0),0);
      const complete=accepted.length===ids.length&&count===Number(values.expected);
      output.textContent=[(complete?"Counts match":"Review needed")+" · "+accepted.length+" of "+ids.length+
        " accepted · "+count+" of "+values.expected+" rows",...lines].join("\n");
    })}>
      <label>Batch IDs<textarea name="batches" required></textarea></label>
      <label>Source rows<input type="number" min="1" name="expected" required></label>
      <button>Check receipts</button>
      <output style="white-space:pre-wrap;overflow-wrap:anywhere"></output>
    </form>
  </details>`;
}

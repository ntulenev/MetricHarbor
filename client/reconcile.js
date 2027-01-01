import {html,submit,date} from "./ui.js";
/** @import {Context,Item} from "./ui.js" */

/** @param {Context} ctx @param {Item} schema @param {(actor:string)=>string} actorLabel */
export function reconcile(ctx,schema,actorLabel){
  let revision=0;
  /** @param {Event} event */
  function invalidate(event){
    revision++;
    const form=/** @type {HTMLFormElement} */(event.currentTarget);
    const result=form.querySelector("output");
    if(result&&result.textContent)result.textContent="Inputs changed. Check receipts again.";
  }
  return html`<details class="panel work-form">
    <summary>Reconcile a delivery</summary>
    <p>Use the manifest for one run. Paste up to 50 batch IDs. Repeated IDs count once.
      Accepted rows include unchanged inputs.</p>
    <form class="work-form" @input=${invalidate} @submit=${submit(ctx,async(values,form)=>{
      const ticket=++revision;
      const output=/** @type {HTMLElement} */(form.querySelector("output"));
      output.textContent="";
      const ids=[...new Set(values.batches.toLowerCase().trim().split(/[\s,]+/))];
      if(ids.length>50||ids.some(id=>!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/).test(id)))
        throw Error("Enter 1 to 50 full batch IDs.");
      if(Number(values.unique)>Number(values.expected))throw Error("Distinct keys cannot exceed source rows.");
      output.textContent="Checking receipts…";
      const result=await ctx.api("/datasets/"+schema.id+"/imports/reconcile","POST",ids)
        .catch(error=>{
          if(ctx.signal.aborted||ticket!==revision)return;
          output.textContent="Check failed. Refresh to retry.";
          throw error;
        });
      if(ctx.signal.aborted||ticket!==revision)return;
      const receipts=/** @type {Item[]} */(result.receipts);
      const accepted=receipts.filter(r=>r.status==="accepted").length;
      const rows=result.acceptedRows,keys=result.distinctKeys;
      const overlap=keys==null?null:rows-keys;
      const matches=accepted===ids.length&&rows===Number(values.expected)&&overlap===0&&
        (!values.unique||keys===Number(values.unique));
      const lines=ids.map(id=>{
        const item=receipts.find(r=>r.batchId===id);
        return id+" · "+(item?item.status+" · "+actorLabel(item.actor)+" · "+date(item.at):"no receipt");
      });
      output.textContent=[
        (matches?"Counts match":"Review needed")+" · "+accepted+" of "+ids.length+" batches accepted",
        rows==null?"Accepted count unavailable for one or more receipts.":rows+" of "+values.expected+" source rows accepted",
        keys==null?"Distinct keys unavailable for one or more receipts.":
          keys+(values.unique?" of "+values.unique:"")+" distinct keys · "+overlap+" repeated rows",
        "Confirm reporting periods and required teams in Project health.",...lines
      ].join("\n");
    })}>
      <label>Batch IDs<textarea name="batches" required></textarea></label>
      <label>Source rows<input type="number" min="1" name="expected" required></label>
      <label>Distinct source keys (optional)<input type="number" min="1" name="unique"></label>
      <button>Check receipts</button>
      <output aria-live="polite" style="white-space:pre-wrap;overflow-wrap:anywhere"></output>
    </form>
  </details>`;
}

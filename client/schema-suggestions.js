import {html,render,select,table} from "./ui.js";
import {csvSample,suggestSchema} from "./csv-sample.js";

/** @param {AbortSignal} signal @param {(plan:ReturnType<typeof suggestSchema>)=>void} apply */
export function schemaSuggestions(signal,apply){
  const card=document.createElement("details");
  card.className="panel schema-suggestions";
  /** @type {Awaited<ReturnType<typeof csvSample>>|undefined} */
  let sample;
  let revision=0;
  let message="";
  async function inspect(){
    const file=card.querySelector("input")?.files?.[0];
    const delimiter=card.querySelector("select")?.value||",";
    const turn=++revision;
    sample=undefined;
    message=file?"Reading sample…":"";
    draw();
    if(!file)return;
    try{
      const data=await csvSample(file,delimiter);
      if(turn!==revision||signal.aborted)return;
      sample=data;
      message="Reviewed "+data.rows.length+" sample rows. Confirm the full file during import.";
    }catch(error){
      if(turn!==revision||signal.aborted)return;
      message=error instanceof Error?error.message:"Unable to read the file.";
    }
    draw();
  }
  /** @param {number} [selected] */
  function draw(selected){
    const plan=sample?suggestSchema(sample,selected):null;
    render(html`<summary>Suggest fields from CSV</summary>
      <p>Inspect up to 100 complete rows within the first 128 KiB in this browser.
        Use UTF-8, ISO dates or timestamps with offsets, and a point for decimals. Review all suggestions before creating a dataset.</p>
      <div class="row" @change=${inspect}>
        ${select("Sample delimiter","sampleDelimiter",[[",","Comma"],[";","Semicolon"],["\t","Tab"]])}
        <label>Sample CSV<input type="file" accept=".csv,text/csv"></label>
      </div>
      <p role="status">${message}</p>
      ${plan ? !plan.choices.length ? html`<p role="alert">No consistent timestamp found.
        Use YYYY-MM-DD or ISO instants with Z or an explicit offset on every row. You can also define the dataset manually.</p>` :
        html`<div @change=${(/** @type {Event} */ event)=>{
          const value=/** @type {HTMLSelectElement} */(event.target).value;
          draw(value===""?-1:Number(value));
        }}>${select("Observation column","sampleTime",[["","Choose a timestamp"],...plan.choices.map(c=>[String(c.index),c.name])],
          plan.time?String(plan.time.index):"")}</div>
        ${plan.time?html`
          ${table(["CSV heading","Field code","Type","Usage"],plan.fields.map(f=>[
            f.name,f.key,f.type,f.keyPart?"Row key":f.required?"Required":"Optional"
          ]))}
          ${plan.duplicate ? html`<p role="alert">The suggested key repeats. Select additional row keys below or correct the file before import.</p>` : ""}
          <p>Time is part of every key. Check identifiers, missing values and uniqueness across the whole file.</p>
          <button type="button" @click=${()=>apply(plan)}>Use suggested fields</button>`:""}`:""}
    `,card);
  }
  draw();
  return card;
}

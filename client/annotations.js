import {html,field,select} from "./ui.js";
import {storyDialog} from "./story-dialog.js";
import {eventCaption} from "./event-range.js";
/** @import {Item} from "./ui.js" */

/** @param {Item} w @param {AbortSignal} signal @param {()=>void} changed */
export function annotationEditor(w,signal,changed){
  if(!["bar","line","stackedBar","heatmap","dualAxis"].includes(w.type)||w.interval==="total")return "";
  /** @type {Item[]} */
  const notes=w.annotations||[];
  /** @param {number} index */
  function edit(index){
    const note=notes[index]||{};
    storyDialog(index===notes.length?"Add event":"Edit event",html`
      ${select("Event type","kind",["release","incident","maintenance","note"],note.kind)}
      <label>Title<input name="title" maxlength="160" required .value=${note.title||""}></label>
      <div class="row">${field("Start date","from",note.from||"","date")}
        ${field("Through (optional)","through",note.through||"","date",false)}</div>
      ${w.interval==="hour"?html`<label>Hour of a single point (0–23)
        <input type="number" min="0" max="23" step="1" name="hour" .value=${String(note.hour??"")}></label>`:""}
      ${w.groupBy?html`<label>Series value (blank for all)
        <input name="group" maxlength="256" .value=${note.group||""}></label>`:""}
      <label>Explanation<textarea name="text" required rows="4" maxlength="600"
        .value=${note.text||""}></textarea></label>
      <small>Dates use the metric calendar. The last day of a range is included.</small>`,signal,d=>{
        if(!d.title.trim()||!d.text.trim())throw Error("Add a title and an explanation.");
        if(d.through&&d.through<d.from)throw Error("The end must be on or after the start.");
        if(d.hour&&d.through)throw Error("Choose an hour or an end date.");
        const next=notes.slice();
        next[index]={kind:d.kind,title:d.title.trim(),text:d.text.trim(),from:d.from,
          through:d.through||null,group:d.group||null,hour:d.hour?Number(d.hour):null,public:!!d.public};
        w.annotations=next;
        changed();
      },note.public);
  }
  return html`<section class="event-editor"><b>Chart events</b>
    ${notes.map((item,i)=>html`<p>${eventCaption(item)} · ${item.public?"Public if shared":"Members"}</p>
      <div class="row"><button @click=${()=>edit(i)}>Edit event</button>
      <button @click=${()=>{
        if(confirm("Remove this event from the draft?")){
          w.annotations=notes.filter((_,index)=>index!==i);
          changed();
        }
      }}>Remove</button></div>`)}
    <button ?disabled=${notes.length>=32} @click=${()=>edit(notes.length)}>+ Add event</button></section>`;
}

import {html,render,select} from "./ui.js";
import {storyDialog} from "./story-dialog.js";
import {documentationLink,inlineText,storyLines,placedBlocks,shiftedBlocks} from "./story-text.js";
/** @import {Context,Item} from "./ui.js" */

const styles=[["description","Section description"],["text","Text"],["info","Information"],
  ["warning","Warning"],["success","Success"]];

/** @param {string} text */
function richText(text){
  /** @param {string} line */
  const inline=line=>inlineText(line).map(t=>t.kind==="strong"?html`<strong>${t.text}</strong>`:
    t.kind==="em"?html`<em>${t.text}</em>`:t.kind==="code"?html`<code>${t.text}</code>`:t.text);
  return storyLines(text).map(row=>row.kind==="list"?
    html`<ul>${row.lines.map(line=>html`<li>${inline(line)}</li>`)}</ul>`:
    row.kind==="heading"?html`<h3>${inline(row.lines[0])}</h3>`:html`<p>${inline(row.lines[0])}</p>`);
}

/** @param {Context} ctx @param {Item} section @param {Item[]} boards @param {()=>void} changed
 * @param {Item} [original] */
function editBlock(ctx,section,boards,changed,original){
  /** @type {Item[]} */
  const blocks=section.blocks||[];
  const item=original||{};
  /** @param {Event} event */
  function preview(event){
    const form=/** @type {HTMLElement} */(event.currentTarget).closest("form");
    const slot=form?.querySelector(".story-preview");
    const area=form?.querySelector("textarea");
    if(area&&slot)render(richText(area.value),/** @type {HTMLElement} */(slot));
  }
  /** @param {MouseEvent} e @param {string} symbol @param {boolean} line */
  function format(e,symbol,line){
    const button=/** @type {HTMLButtonElement} */(e.currentTarget);
    const area=button.form?.querySelector("textarea");
    if(!area)return;
    const start=area.selectionStart,end=area.selectionEnd;
    const selected=area.value.slice(start,end)||"Text";
    const prefix=(line&&start&&area.value[start-1]!=="\n"?"\n":"")+symbol;
    const suffix=line?(end<area.value.length&&area.value[end]!=="\n"?"\n":""):symbol;
    area.setRangeText(prefix+selected+suffix,start,end);
    area.focus();
    area.setSelectionRange(start+prefix.length,start+prefix.length+selected.length);
    preview(e);
  }
  const choices=styles.filter(([kind])=>kind!=="description"||!blocks.some(b=>b!==item&&b.kind===kind));
  const options=boards.filter(b=>b.id!==ctx.id).map(b=>[b.id,b.design.name]);
  storyDialog(original?"Edit content":"Add content",html`
    <div class="row">${select("Style","kind",choices,item.kind||"text")}
      ${select("Position","placement",[["above","Above charts"],["below","Below charts"]],item.placement||"above")}</div>
    <div class="row story-tools" role="group" aria-label="Format selected text">
      ${[["Bold","**"],["Italic","*"],["Code","\x60"],["Heading","## "],["List","- "]].map(([label,symbol])=>
        html`<button type="button" @click=${(/** @type {MouseEvent} */ e)=>format(e,symbol,symbol.endsWith(" "))}>${label}</button>`)}
    </div>
    <label>Text or Markdown<textarea required rows="5" name="text" maxlength="4000" @input=${preview}
      .value=${item.text||""}></textarea></label>
    <div><b>Preview</b><div class="story-preview story-copy">${richText(item.text||"")}</div></div>
    ${select("Related dashboard","dashboard",[["","None"],...options],item.dashboard||"")}
    <label>Documentation link (optional)<input name="documentation" type="url" maxlength="2048"
      placeholder="https://docs.example.invalid/" .value=${item.documentation||""}></label>`,
    ctx.signal,d=>{
      if(!d.text.trim()||d.text.length>4000)throw Error("Enter 1 to 4,000 characters.");
      if(d.kind==="description"&&d.placement!=="above")throw Error("Place the section description above charts.");
      const address=d.documentation.trim();
      if(address&&!documentationLink(address))throw Error("Use an HTTPS address without credentials.");
      const block={text:d.text.trim(),kind:d.kind,placement:d.placement,public:!!d.public,
        dashboard:d.dashboard||null,documentation:address||null};
      section.blocks=original?blocks.map(b=>b===original?block:b):[...blocks,block];
      changed();
    },item.public);
}

/** @param {Context} ctx @param {Item} section @param {Item[]} boards @param {()=>void} changed */
export function addContent(ctx,section,boards,changed){
  return html`<button ?disabled=${section.blocks?.length>=12}
    @click=${()=>editBlock(ctx,section,boards,changed)}>+ Add content</button>`;
}

/** @param {Context} ctx @param {Item} section @param {string} placement
 * @param {Item[]} [boards] @param {()=>void} [changed] */
export function content(ctx,section,placement,boards=[],changed){
  /** @type {Item[]} */
  const blocks=section.blocks||[];
  const selected=placedBlocks(blocks,placement);
  const peers=selected.filter(b=>b.kind!=="description");
  return selected.map(item=>{
    const url=documentationLink(item.documentation);
    const label=styles.find(([kind])=>item.kind===kind)?.[1];
    const index=peers.indexOf(item);
    const related=typeof item.dashboard==="string"&&/^[a-f0-9-]{36}$/i.test(item.dashboard);
    /** @param {number} amount */
    const move=amount=>{section.blocks=shiftedBlocks(blocks,item,amount);changed?.();};
    return html`<div class="story-copy" data-kind=${item.kind}>
      ${["info","warning","success"].includes(item.kind)?html`<strong>${label}</strong>`:""}
      ${richText(item.text)}
      ${related||url?html`<div class="row story-links">
        ${related?html`<a href=${"#"+ctx.project.id+"/overview/"+item.dashboard}>Related dashboard</a>`:""}
        ${url?html`<a href=${url} target="_blank" rel="noopener noreferrer">Documentation ↗</a>`:""}
      </div>`:""}
      ${changed?html`<div class="row story-tools"><small>${item.public?"Public if shared":"Members"}</small>
        <button @click=${()=>editBlock(ctx,section,boards,changed,item)}>Edit ${label?.toLowerCase()}</button>
        ${index>=0&&peers.length>1?html`<button ?disabled=${!index} @click=${()=>move(-1)}>Move up</button>
          <button ?disabled=${index===peers.length-1} @click=${()=>move(1)}>Move down</button>`:""}
        <button @click=${()=>{
          if(confirm("Remove this content from the draft?")){
            section.blocks=blocks.filter(block=>block!==item);
            changed();
          }
        }}>Remove</button></div>`:""}
    </div>`;
  });
}

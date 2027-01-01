import {names,possible,accepts,calculationInputs,countsRows,conditional,calculationHelp} from "./calculations.js";
import {previewMetric} from "./metric-preview.js";
import {calculationLabel} from "./metric-dialog.js";
import {rateLabel} from "./rates.js";
import {goalSummary,targetLabel} from "./goals.js";
import { format } from "./series.js";
import { html, render, field, select, submit, table, heading, all, date } from "./ui.js";
/** @import {Context,Item} from './ui.js' */
/** @param {Context} ctx */
export async function metrics(ctx) {
  const { api, project, show, id, run, go } = ctx;
  const edit = ["admin", "editor"].includes(project.role) && !project.archived;
  const pageSize=50;
  let cursor=0,search="";
  /** @param {number} start @returns {Promise<Item[]>} */
  const windowAt=start=>api("/metric-discovery?cursor="+start+"&limit="+(pageSize+1)+
    "&search="+encodeURIComponent(search),"GET",undefined,undefined,ctx.signal);
  let metricPage=await windowAt(cursor);
  const old=id&&id!=="new"&&edit?await api("/metrics/"+encodeURIComponent(id)):undefined;
  /** @param {number} start */
  async function move(start){
    const ticket=++generation;
    const next=await windowAt(start);
    if(ctx.signal.aborted||ticket!==generation)return;
    cursor=start;
    metricPage=next;
    draw();
  }
  const sets = edit
    ? (await all(api, "/datasets")).filter((s) => !s.archived)
    : [];
  let ds = sets.find((s) => s.id === old?.schema.id) || sets[0];
  let generation = 0;
  /** @param {Event} event */
  function invalidate(event) {
    generation++;
    const form = /** @type {HTMLFormElement} */ (event.currentTarget);
    const output = form.querySelector("output");
    if (output) output.hidden = true;
  }
  /** @param {Event} event */
  function chooseCalculation(event) {
    const form = /** @type {HTMLFormElement} */ (event.currentTarget);
    syncCalculation(form);
  }
  /** @param {HTMLFormElement} form */
  function syncCalculation(form){
    const value = /** @type {HTMLSelectElement} */ (form.elements.namedItem("valueField"));
    const calc = /** @type {HTMLSelectElement} */ (form.elements.namedItem("aggregation"));
    const fields=/** @type {Item[]} */ (ds?.fields||[]);
    if(!possible(calc.value,fields))calc.value=possible("sum",fields)?"sum":"countRows";
    const kind=calc.value;
    const unit=/** @type {HTMLInputElement} */ (form.elements.namedItem("unit"));
    const rate=["percentOfTotal","ratioOfSums"].includes(kind);
    const valid=Array.from(value.options).filter((option,i)=>{
      option.disabled=!accepts(kind,fields[i]);
      return !option.disabled;
    });
    if(value.selectedOptions[0]?.disabled)value.value=valid[0]?.value||"";
    value.disabled=countsRows(kind);
    const label=value.closest("label");
    if(label)label.hidden=value.disabled;
    for(const group of form.querySelectorAll("fieldset[data-calculation]")){
      const active=group.getAttribute("data-calculation")?.split(" ").includes(kind)??false;
      const section=/** @type {HTMLFieldSetElement} */ (group);
      section.hidden=section.disabled=!active;
      if(!active)continue;
      const select=section.querySelector("select");
      if(!select)continue;
      if(conditional(kind)){
        const column=fields.find(f=>f.key===select.value);
        const slot=section.querySelector(".condition-value");
        const binding=JSON.stringify([ds?.id,column?.key]);
        if(slot&&column&&slot.getAttribute("data-key")!==binding){
          slot.setAttribute("data-key",binding);
          const initial=old?.schema.id===ds?.id&&old?.condition?.field===column.key?old?.condition?.equalsValue:"";
          const choices=column.allowed?.length?column.allowed:column.type==="boolean"?["true","false"]:[];
          render(choices.length?html`<label>Equals<select name="equalsValue" required>
            ${choices.map((/** @type {string} */ item)=>html`<option ?selected=${item===initial}>${item}</option>`)}
          </select></label>`:field("Equals","equalsValue",initial,["number","date"].includes(column.type)?column.type:"text"),
            /** @type {HTMLElement} */(slot));
        }
      }else{
        const options=Array.from(select.options).filter(o=>!(o.disabled=o.value===value.value));
        if(select.value===value.value||!select.value)select.value=options[0]?.value||"";
      }
    }
    const help=form.querySelector(".calculation-help");
    if(help)help.textContent=calculationHelp(kind);
    if(rate&&!unit.readOnly){
      unit.dataset.original=unit.value;
      unit.value="%";
    }
    if(!rate&&unit.readOnly)unit.value=unit.dataset.original??"";
    unit.readOnly=rate;
  }
  /** @param {string} url @param {Item} [data] */
  async function calculate(url, data) {
    const ticket = ++generation;
    const current = () => !ctx.signal.aborted && ticket === generation;
    try {
      const result = await api(url, data ? "POST" : "GET", data, undefined, ctx.signal);
      if (current()) return result;
    } catch (error) {
      if (current()) throw error;
    }
  }
  function draw() {
    const metrics=metricPage.slice(0,pageSize);
    const more=metricPage.length>pageSize;
    const hint="Name, code, category"+(ctx.me.publicView?"":" or owner");
    const suggestions=new Set(metrics.flatMap(m=>[m.name,m.key,m.category,m.owner]).filter(Boolean));
    /** @type {Item[]} */
    const fields = ds?.fields || [];
    show(
      html`${heading(
        "Metrics",
        edit
          ? html`<button class="primary" @click=${() => go("metrics/new")}>
              New metric
            </button>`
          : "",
      )}
      ${edit?"":html`<p class="catalog-guide">Explore metrics used on published dashboards.
        Open a metric’s details to find its dashboards, or select Preview to calculate a value
        with your own dates and filters. Your preview leaves the dashboards unchanged.</p>`}
      ${edit && id
        ? ds
          ? html`<form
              class="panel"
                @input=${invalidate} @change=${chooseCalculation}
              @submit=${submit(ctx, async (d, f) => {
                const target=d.target.trim();
                if(Boolean(target)!==Boolean(d.direction))
                  throw Error("Choose a target direction and enter a value, or leave both empty.");
                const data = {
                  goal:target?{direction:d.direction,target}:null,
                  name: d.name,
                  category:d.category.trim()||null,
                  key: old?.key || d.key,
                  description: d.description,
                  owner: d.owner,
                  datasetId: ds.id,
                  aggregation: d.aggregation,
                  unit: d.unit,
                  ...calculationInputs(d),
                  precision: Number(d.precision),
                  dimensions: new FormData(f).getAll("dimension"),
                  freshnessHours: d.freshness ? Number(d.freshness) : null,
                };
                  if (d.intent === "preview") {
                    const range = new URLSearchParams({from:d.from,to:d.to});
                    const result = await calculate("/metrics/preview?" + range, data);
                    if (!result) return;
                    f.querySelector("output")?.removeAttribute("hidden");
                    f.querySelector("output")?.replaceChildren(
                      (result.points.length ? format(result.points[0].exactValue ?? result.points[0].value,result.precision) : "No observations")
                      + " " + result.unit + " · " + result.timeZone + " · proposed v" + ((old?.version || 0) + 1)
                      + (result.stale ? " · Stale" : "") + " · " + result.precision + " decimal places"
                      + (result.goal?" · "+goalSummary(result):"")
                      + (result.points[0]?.rate?" · "+rateLabel(result.points[0].rate):""));
                    return;
                  }
                  generation++;
                  const m = await api(
                  "/metrics" + (old ? "/" + old.key : ""),
                  old ? "PATCH" : "POST",
                  data,
                  old?.version,
                );
                go("metrics");
                return m && undefined;
              })}
            >
              <div class="row">
                ${field("Metric name", "name", old?.name)}${old
                  ? html`<b>${old.key}</b>`
                  : field("Stable code", "key")}
                ${field("Category","category",old?.category??"","text",false)}${field("Owner", "owner", old?.owner || ctx.me.name)}${field(
                  "Description",
                  "description",
                  old?.description,
                  "text",
                  false,
                )}
                <label
                  >Dataset<select
                    @change=${(/** @type {Event} */ e) => {
                      ds =
                        sets[
                          Number(
                            /** @type {HTMLSelectElement} */ (e.target).value,
                          )
                        ];
                        generation++;
                      draw();
                    }}
                  >
                    ${sets.map(
                      (s, i) =>
                        html`<option value=${i} ?selected=${s === ds}>
                          ${s.name}
                        </option>`,
                    )}
                  </select></label
                >
                <label>Calculation<select name="aggregation" aria-label="Calculation">
                  ${Object.entries(names).map(([kind,label])=>{
                    const initial=old?.aggregation||(possible("sum",fields)?"sum":"countRows");
                    return html`<option value=${kind} ?selected=${initial===kind}
                      ?disabled=${!possible(kind,fields)}>${label}</option>`;
                  })}
                </select></label>
                ${select("Value field","valueField",fields.map(f=>[f.key,
                  f.name+" ("+f.key+")"+(f.prepared?" · prepared":"")]),old?.valueField)}
                ${field("Unit", "unit", old?.unit)}${field(
                  "Decimal places",
                  "precision",
                  old?.precision ?? 0,
                  "number",
                )}
                ${field(
                  "Freshness (hours)",
                  "freshness",
                  old?.freshnessHours ?? "",
                  "number",
                  false,
                )}
              </div>
              <p class="calculation-help"></p>
              ${["ratioOfSums","weightedAvg"].map(kind=>{
                const weight=kind==="weightedAvg";
                return html`<fieldset hidden disabled data-calculation=${kind}>
                  <legend>${names[kind]}</legend>
                  ${select(weight?"Weight field":"Denominator field",weight?"weightField":"denominatorField",
                    fields.filter(f=>f.type==="number"&&!f.prepared).map(f=>[f.key,f.name+" ("+f.key+")"]),
                    weight?old?.weightField:old?.denominatorField)}
                </fieldset>`;
              })}
              <fieldset hidden disabled data-calculation="countIf sumIf">
                <legend>Match observations</legend>
                <div class="row">
                  ${select("Field","conditionField",fields.filter(f=>!f.prepared).map(f=>[f.key,f.name]),old?.condition?.field)}
                  <div class="condition-value"></div>
                </div>
              </fieldset>
              <fieldset>
                <legend>Target (optional)</legend>
                <div class="row">
                  ${select("Target direction","direction",[["","No target"],["atLeast","At least (≥)"],
                    ["atMost","At most (≤)"]],old?.goal?.direction||"")}
                  ${field("Target value","target",old?.goal?.target||"","text",false)}
                </div>
                <small>Use the metric unit and a decimal point. The target is saved with this version.
                  Enable it on each widget under Display.</small>
              </fieldset>
              <h2>Allowed dimensions</h2>
              <div class="row">
                ${fields.map(
                  (f) =>
                    html`<label
                      >${f.name}<input
                        type="checkbox"
                        name="dimension"
                        value=${f.key}
                        .checked=${old?.dimensions.includes(f.key) ??
                        f.keyPart}
                    /></label>`,
                )} <button class="primary">Save metric</button>
              </div>
                  <details><summary>Test before saving</summary>
                    <div class="row">
                      ${field("Preview from","from",new Date(Date.now()-29*86400000).toISOString().slice(0,10),"date")}
                      ${field("Preview until (exclusive)","to",new Date(Date.now()+86400000).toISOString().slice(0,10),"date")}
                      <button name="intent" value="preview">Test calculation</button>
                      <output aria-live="polite"></output>
                    </div>
                  </details>
                </form>`
          : html`<p>Create an active dataset first.</p>`
        : ""}
      ${!id?html`<form class="row discovery" role="search" @submit=${submit(ctx,async d=>{
        search=d.search.trim();
        await move(0);
      })}>
        <label>Search metrics
          <input type="search" list="catalog-terms" maxlength="160" aria-describedby="search-fields"
            name="search" .value=${search}>
        </label>
        <small id="search-fields">${hint}</small>
        <datalist id="catalog-terms">${[...suggestions].map(value=>html`<option value=${value}></option>`)}</datalist>
        <button class="primary">Search</button>
        ${search?html`<button type="button" @click=${()=>run(async()=>{search="";await move(0);})}>Clear search</button>`:""}
        <small role="status">${metrics.length}${more?"+":""} visible ${metrics.length===1?"version":"versions"}${search?" matching “"+search+"”":""}</small>
      </form>`:""}
      ${table(
        ["Metric", "Code", "Version", "Calculation", "Unit", ...(ctx.me.publicView ? [] : ["Owner"]), ""],
        metrics.map(m => [
          html`<div class="metric-summary"><strong>${m.name}</strong>${m.category?html`<br><small>${m.category}</small>`:""}
            <details class="metric-usage"><summary>Details · ${m.publications.length} ${m.publications.length===1?"dashboard":"dashboards"}</summary>
              <p>${m.timeZone} · ${m.grain==="instant"?"Timestamp":"Calendar day"}</p>
              <p>Group by ${m.dimensions.map((/** @type {Item} */ f)=>f.name+" ("+f.type+")").join(", ")||"no dimensions"}</p>
              <p>Last delivery ${date(m.delivered)}${!m.delivered?" · No imports":m.freshnessHours?
                (Date.now()-Date.parse(m.delivered)>m.freshnessHours*3600000?" · Stale":" · Fresh"):""}
                ${m.freshnessHours?" · "+m.freshnessHours+"h limit":""}</p>
              <ol class="reading-flow" aria-label="Metric dependencies">
                <li>${m.grain==="instant"?"Timestamped rows":"Daily rows"}</li>
                <li>${calculationLabel(m.aggregation)} · v${m.version}</li>
                <li>${m.publications.length?"Published dashboards":"No published dashboards"}</li>
              </ol>
              ${m.publications.map((/** @type {Item} */ b)=>html`<a href=${"#"+project.id+"/overview/"+b.dashboard}>${b.name}</a>`)}
            </details></div>`,
          m.key,
          html`<div class="catalog-version">v${m.version}<br><small>${m.version===m.current?"Current":"Latest visible v"+m.current}</small></div>`,
          calculationLabel(m.aggregation),
          m.goal?html`<div>${m.unit}<br><small>${targetLabel(m.goal,m.unit)}</small></div>`:m.unit,
          ...(ctx.me.publicView ? [] : [m.owner]),
          html`<button class="preview-metric" aria-haspopup="dialog" @click=${()=>previewMetric(ctx,m)}>Preview</button>
            ${edit && m.version===m.current
              ? html`<button @click=${() => go("metrics/" + m.key)}>
                  Revise
                </button>`
              : ""}`,
        ]),
      )}
      ${cursor||more?html`<div class="row">
        <button ?disabled=${!cursor} @click=${()=>run(()=>move(cursor-pageSize))}>Previous</button>
        <span aria-live="polite">Page ${1+cursor/pageSize}</span>
        <button ?disabled=${!more} @click=${()=>run(()=>move(cursor+pageSize))}>Next</button>
      </div>`:""}
      `,
    );
    const calculation=document.querySelector("#content select[name=aggregation]");
    if(calculation?.closest("form"))syncCalculation(/** @type {HTMLFormElement} */(calculation.closest("form")));
  }
  draw();
}

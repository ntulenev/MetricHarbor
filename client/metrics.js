import {names,possible,accepts,calculationInputs,countsRows,conditional,calculationHelp} from "./calculations.js";
import {previewMetric} from "./metric-preview.js";
import {draftQuery,draftReading,samplePeriod} from "./metric-draft.js";
import {definitionHint} from "./portfolio-reading.js";
import {calculationLabel} from "./metric-dialog.js";
import {rateLabel} from "./rates.js";
import {goalSummary,targetLabel} from "./goals.js";
import { html, render, field, select, submit, table, heading, all, date } from "./ui.js";
/** @import {Context,Item} from './ui.js' */
/** @param {Context} ctx */
export async function metrics(ctx) {
  const { api, project, show, id, run, go } = ctx;
  const edit = ["admin", "editor"].includes(project.role) && !project.archived;
  const guided = edit && id==="new" && ctx.sub==="guided";
  const coverage=/** @type {Item[]} */(guided ?
    (await api("/workspace/health","GET",undefined,undefined,ctx.signal)).datasets : []);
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
  const preferred=coverage.find(d=>d.last)?.id;
  let ds = sets.find((s) => s.id === (old?.schema.id??preferred)) || sets[0];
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
    const active=new FormData(form).getAll("dimension");
    for(const breakdown of form.querySelectorAll("select[name=breakdown],select[name=previewFilter]")){
      if(!(breakdown instanceof HTMLSelectElement))continue;
      for(const option of breakdown.options)option.disabled=!!option.value&&!active.includes(option.value);
      if(breakdown.selectedOptions[0]?.disabled)breakdown.value="";
    }
    const filter=/** @type {HTMLSelectElement} */(form.elements.namedItem("previewFilter"));
    const filterValue=/** @type {HTMLInputElement} */(form.elements.namedItem("previewValue"));
    const binding=JSON.stringify([ds.id,filter.value]);
    if(filterValue.dataset.field!==binding){
      filterValue.value="";
      filterValue.disabled=!filter.value;
      filterValue.dataset.field=binding;
      const column=ds.fields.find((/** @type {Item} */ f)=>f.key===filter.value);
      const choices=column?.type==="boolean"?["true","false"]:column?.allowed||[];
      render(choices.map((/** @type {string} */ item)=>html`<option value=${item}></option>`),
        /** @type {HTMLDataListElement} */(form.querySelector("#preview-options")));
    }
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
    const hint=form.querySelector(".definition-hint");
    if(hint)hint.textContent=definitionHint(kind);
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
    const period=samplePeriod(coverage.find(row=>row.id===ds?.id)?.last,guided ? ds?.timeZone||"UTC" : "UTC");
    show(
      html`${heading(
        guided?"Build your first metric":"Metrics",
        edit
          ? guided ? html`<button @click=${()=>go("overview/setup")}>Project setup</button>` :
            html`<button class="primary" @click=${() => go("metrics/new")}>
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
                    const output=/** @type {HTMLOutputElement} */(f.querySelector("output"));
                    const path=draftQuery(d,data.dimensions);
                    output.hidden=false;
                    render(html`Checking the calculation…`,output);
                    const result = await calculate(path, data).catch(error=>{
                      render(html`Preview unavailable. Check your inputs and try again.`,output);
                      throw error;
                    });
                    if (!result) return;
                    const reading=draftReading(result,d.aggregation,!!d.breakdown);
                    render(html`<strong>${reading.caption}</strong>
                      <span>${names[d.aggregation]} · ${ds.name} · ${result.timeZone} · proposed v${(old?.version||0)+1}
                        ${result.stale?" · Stale":""} · ${result.precision} decimal places</span>
                      ${reading.expression?html`<span>${reading.expression}</span>`:""}
                      ${reading.missing?html`<span>${reading.missing} without a measured value</span>`:""}
                      ${reading.rows.length?table([fields.find(field=>field.key===d.breakdown)?.name||"Group",
                        result.unit,"Exact"],reading.rows):""}
                      ${reading.more?"Showing the first 50 groups. The summary includes all returned groups.":""}
                      ${result.goal&&!d.breakdown?goalSummary(result):""}
                      ${result.points[0]?.rate&&!d.breakdown?rateLabel(result.points[0].rate):""}`,output);
                    output.scrollIntoView({block:"nearest"});
                    return;
                  }
                  generation++;
                  const m = await api(
                  "/metrics" + (old ? "/" + old.key : ""),
                  old ? "PATCH" : "POST",
                  data,
                  old?.version,
                );
                go(guided?"overview/setup":"metrics");
                return m && undefined;
              })}
            >
              ${guided?html`<h2>1. Describe the metric</h2>
                <p>Use a name readers will recognize and a stable lowercase code for integrations.</p>`:""}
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
              </div>
              <small>Readers see the published description. <span class="definition-hint"></span>
                Leave out private filters and identifiers.</small>
              ${guided?html`<h2>2. Choose the source and calculation</h2>
                <p>Choose the value field and its unit. Check the calculation rule below before testing.</p>`:""}
              <div class="row">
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
              ${guided?html`<p>Enable a field such as Store for the starter dashboard’s filter and bar chart.
                Leave all dimensions unchecked for a metric without a breakdown.</p>`:""}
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
                )} ${!guided?html`<button class="primary">Save metric</button>`:""}
              </div>
                  <details ?open=${guided}><summary>${guided?"3. Verify the result":"Test before saving"}</summary>
                    <p>Choose an allowed dimension to inspect contributions. Only additive calculations show a combined total.</p>
                    <div class="row">
                      ${field("Preview from","from",period.from,"date",false)}
                      ${field("Preview until (exclusive)","to",period.to,"date",false)}
                      ${select("Preview breakdown","breakdown",[["","One total"],...fields.map(f=>[f.key,f.name])])}
                      ${select("Preview filter","previewFilter",[["","All rows"],...fields.map(f=>[f.key,f.name])])}
                      <label>Filter value<input name="previewValue" list="preview-options" /></label>
                      <datalist id="preview-options"></datalist>
                      <button name="intent" value="preview">Test calculation</button>
                    </div>
                    <output class="draft-reading" aria-live="polite"></output>
                  </details>
                  ${guided?html`<button class="primary">Save metric</button>`:""}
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

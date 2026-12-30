import {rateLabel} from "./rates.js";
import {goalSummary,targetLabel} from "./goals.js";
import { format } from "./series.js";
import { html, field, select, submit, table, heading, all, date } from "./ui.js";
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
    preview=undefined;
    draw();
  }
  const sets = edit
    ? (await all(api, "/datasets")).filter((s) => !s.archived)
    : [];
  let ds = sets.find((s) => s.id === old?.schema.id) || sets[0];
  /** @type {Item|undefined} */
  let preview;
  let generation = 0;
  /** @param {Event} event */
  function invalidate(event) {
    generation++;
    const form = /** @type {HTMLFormElement} */ (event.currentTarget);
    const output = form.querySelector("output");
    if (output) output.hidden = true;
    if (preview) preview.result = null;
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
    const field = ds?.fields.find((/** @type {Item} */ f) => f.key === value.value);
    const denominator=/** @type {HTMLSelectElement} */ (form.elements.namedItem("denominatorField"));
    const unit=/** @type {HTMLInputElement} */ (form.elements.namedItem("unit"));
    const available=Array.from(denominator.options).filter(option=>{
      option.disabled=option.value===value.value;
      return !option.disabled;
    });
    for (const option of calc.options) {
      option.disabled = option.value !== "countRows" &&
        (!field || field.prepared && option.value !== "prepared" ||
          option.value==="ratioOfSums"&&!available.length);
    }
    if (!calc.value || calc.selectedOptions[0].disabled)
      calc.value = field?.prepared ? "prepared" : "countRows";
    const rate=calc.value==="ratioOfSums";
    denominator.disabled=!rate;
    const group=denominator.closest("fieldset");
    if(group)group.hidden=!rate;
    if(rate&&denominator.value===value.value)denominator.value=available[0]?.value||"";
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
                  denominatorField:d.aggregation==="ratioOfSums"?d.denominatorField:null,
                  precision: Number(d.precision),
                  dimensions: new FormData(f).getAll("dimension"),
                  valueField:
                    d.aggregation === "countRows" ? null : d.valueField,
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
                ${select(
                  "Value field",
                  "valueField",
                  fields
                    .filter((f) => f.type === "number")
                    .map((f) => [f.key, f.name + " (" + f.key + ")" + (f.prepared ? " · prepared" : "")]),
                  old?.valueField,
                )}
                  <label>Calculation<select name="aggregation" aria-label="Calculation">
                  ${["sum","countRows","avg","min","max","last","prepared","ratioOfSums"].map(kind=>{
                    const value = fields.find(f=>f.key===old?.valueField) || fields.find(f=>f.type==="number");
                    const disabled = kind!=="countRows" && (!value || value.prepared && kind!=="prepared" ||
                      kind==="ratioOfSums"&&!fields.some(f=>f.type==="number"&&!f.prepared&&f.key!==value.key));
                    const initial = old?.aggregation || (value?.prepared ? "prepared" : value ? "sum" : "countRows");
                    return html`<option value=${kind} ?selected=${initial===kind}
                      ?disabled=${disabled}>${kind==="ratioOfSums"?"Ratio of sums (%)":kind}</option>`;
                  })}</select></label>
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
              <p>
                  Prepared fields allow only a single value per group or a count of rows.
                  To sum or average values, choose an ordinary numeric field.
              </p>
              <fieldset ?hidden=${old?.aggregation!=="ratioOfSums"}>
                <legend>Ratio of sums (%)</legend>
                ${select("Denominator field","denominatorField",
                  fields.filter(f=>f.type==="number"&&!f.prepared).map(f=>[f.key,f.name+" ("+f.key+")"]),
                  old?.denominatorField)}
                <small>The value field is the numerator. Add both fields over complete pairs only,
                  divide the sums, then multiply by 100. A zero denominator has no result.</small>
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
          <input type="search" list="catalog-terms" maxlength="160" placeholder=${hint} name="search" .value=${search}>
        </label>
        <datalist id="catalog-terms">${[...suggestions].map(value=>html`<option value=${value}></option>`)}</datalist>
        <button class="primary">Search</button>
        ${search?html`<button type="button" @click=${()=>run(async()=>{search="";await move(0);})}>Clear search</button>`:""}
        <small role="status">${metrics.length}${more?"+":""} visible ${metrics.length===1?"version":"versions"}${search?" matching “"+search+"”":""}</small>
      </form>`:""}
      ${table(
        ["Metric", "Code", "Version", "Calculation", "Unit", ...(ctx.me.publicView ? [] : ["Owner"]), ""],
        metrics.map(m => [
          html`<div class="metric-summary"><strong>${m.name}</strong>${m.category?html`<br><small>${m.category}</small>`:""}
            <details class="metric-usage"><summary>${m.grain==="instant"?"Instant":"Day"} · ${m.publications.length} published</summary>
              <p>${m.timeZone} · ${m.grain==="instant"?"Timestamp":"Calendar day"}</p>
              <p>Group by ${m.dimensions.map((/** @type {Item} */ f)=>f.name+" ("+f.type+")").join(", ")||"no dimensions"}</p>
              <p>Last delivery ${date(m.delivered)}${!m.delivered?" · No imports":m.freshnessHours?
                (Date.now()-Date.parse(m.delivered)>m.freshnessHours*3600000?" · Stale":" · Fresh"):""}
                ${m.freshnessHours?" · "+m.freshnessHours+"h limit":""}</p>
              ${m.publications.map((/** @type {Item} */ b)=>html`<a href=${"#"+project.id+"/overview/"+b.dashboard}>${b.name}</a>`)}
            </details></div>`,
          m.key,
          html`<div>v${m.version}<br><small>${m.version===m.current?"Current":"Latest visible v"+m.current}</small></div>`,
          m.aggregation==="ratioOfSums"?"Ratio of sums":m.aggregation,
          m.goal?html`<div>${m.unit}<br><small>${targetLabel(m.goal,m.unit)}</small></div>`:m.unit,
          ...(ctx.me.publicView ? [] : [m.owner]),
          html`<button
              @click=${() => {
                generation++;
                preview = {...m};
                draw();
              }}
            >
              Preview
            </button>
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
      ${preview
        ? html`<form
            class="panel row"
            @input=${invalidate}
            @submit=${submit(ctx, async (d) => {
              const data = await calculate(
                "/metrics/" +
                  preview?.key +
                  "/values?" +
                  new URLSearchParams({ ...d, version: preview?.version }),
              );
              if (data && preview && preview.key === data.metricKey && preview.version === data.version) {
                preview.range = d;
                document.querySelector("#content output")?.removeAttribute("hidden");
                preview.result = data;
                draw();
              }
            })}
          >
            <b>${preview.name} v${preview.version}</b>${field(
              "From",
              "from",
              preview.range?.from || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
              "date",
            )}
            ${field(
              "Until (exclusive)",
              "to",
              preview.range?.to || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
              "date",
            )}<button>Calculate</button>
            <output
              >${preview.result
                ? (preview.result.points.length ? format(preview.result.points[0].exactValue ?? preview.result.points[0].value,preview.result.precision) : "No observations") +
                  " " +
                  preview.unit + (preview.result.goal?" · "+goalSummary(preview.result):"")
                : ""}</output
            >
          </form>`
        : ""}`,
    );
    const calculation=document.querySelector("#content select[name=aggregation]");
    if(calculation?.closest("form"))syncCalculation(/** @type {HTMLFormElement} */(calculation.closest("form")));
  }
  draw();
}

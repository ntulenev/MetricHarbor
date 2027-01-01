import {reconcile} from "./reconcile.js";
import { measurement } from "./measurement.js";
import {schemaSuggestions} from "./schema-suggestions.js";
import {
  html,
  field,
  select,
  submit,
  table,
  heading,
  all,
  date,
} from "./ui.js";
/** @import {Context,Item} from './ui.js' */
/** @param {Context} ctx */
export async function datasets(ctx) {
  const { api, project, show, id, run, go } = ctx;
  const admin = project.role === "admin" && !project.archived;
  const writable = !project.archived;
  const columns = (index = 0, optional = false) =>
    html`<div class="row column">
      ${field("Label", "label" + index)}${field(
        "Field code",
        "key" + index,
      )}${select("Type", "type" + index, ["text", "number", "boolean", "date"])}
      ${optional
        ? ""
        : select("Usage", "usage" + index, ["Required", "Row key", "Optional"])}
      ${field(
        "Allowed values, comma separated",
        "allowed" + index,
        "",
        "text",
        false,
      )}
      <label
        >Precomputed<input type="checkbox" name=${"prepared" + index}
      /></label>
    </div>`;
  /** @param {Record<string,string>} d @param {number} i */
  const column = (d, i) => ({
    name: d["label" + i],
    key: d["key" + i],
    type: d["type" + i],
    keyPart: d["usage" + i] === "Row key",
    required: !!d["usage" + i] && d["usage" + i] !== "Optional",
    allowed: d["allowed" + i]
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
    prepared: !!d["prepared" + i],
  });
  if (!id) {
    const data = await all(api, "/datasets");
    show(
      html`${heading(
        "Datasets",
        admin
          ? html`<button class="primary" @click=${() => go("datasets/new")}>
              New dataset
            </button>`
          : "",
      )}
      ${table(
        ["Dataset", "Code", "Time zone", "Version", "Fields"],
        data.map((s) => [
          html`<a href="${"#" + project.id + "/datasets/" + s.id}"
            >${s.name} ${s.archived ? "(archived)" : ""}</a
          >`,
          s.key,
          s.timeZone,
          s.version,
          s.fields.length,
        ]),
      )}`,
    );
    return;
  }
  if (id === "new" && admin) {
    let count = 1;
    let suggested = false;
    const suggestions=schemaSuggestions(ctx.signal,plan=>{
      if(!plan.time)return;
      const current=document.getElementById("dataset-definition");
      if(current?.querySelector("input[name^=label]") &&
        Array.from(current.querySelectorAll("input[name^=label],input[name^=key]")).some(input=>
          /** @type {HTMLInputElement} */(input).value) && !confirm("Replace the fields in this draft?"))return;
      count=plan.fields.length;
      suggested=true;
      draw();
      const form=/** @type {HTMLFormElement} */ (document.getElementById("dataset-definition"));
      /** @param {string} name */
      const control=name=>/** @type {HTMLInputElement} */ (form.elements.namedItem(name));
      plan.fields.forEach((f,i)=>{
        control("label"+i).value=f.name.trim();
        control("key"+i).value=f.key;
        control("type"+i).value=f.type;
        control("usage"+i).value=f.keyPart?"Row key":f.required?"Required":"Optional";
        control("allowed"+i).value="";
        control("prepared"+i).checked=false;
      });
      control("grain").value=plan.time.format==="date"?"day":"instant";
      if(plan.time.format==="date")control("zone").value="UTC";
      control("confirmed").checked=false;
      suggestions.open=false;
      form.dispatchEvent(new Event("input"));
      control("name").focus();
    });
    /** @param {Event} e */
    function example(e) {
      const f = /** @type {HTMLFormElement} */ (e.currentTarget);
      const approval=/** @type {HTMLInputElement|null} */(f.elements.namedItem("confirmed"));
      if(approval && e.target!==approval)approval.checked=false;
      const d = /** @type {Record<string,string>} */ (
        Object.fromEntries(new FormData(f))
      );
      const fields = Array.from({ length: count }, (_, i) => column(d, i));
      f.querySelector("output")?.replaceChildren(
        [
          d.grain === "day" ? "Row 1 · 29 Feb 2028, midnight in " + d.zone : "Row 1 · 2028-02-29T00:00:00Z",
          ...fields.map(
            (f) =>
              f.key +
              " = " +
              (f.allowed[0] || (f.type === "number" ? "12" : f.type === "boolean" ? "true" : f.type === "date" ? "2028-02-29" : "sample")),
          ),
        ].join(" · ") +
          ". Row 2 · Repeat the same key with changed values. Append rejects this conflict. Upsert updates row 1. Key · " +
          ["time", ...fields.filter((f) => f.keyPart).map((f) => f.key)].join(
            " + ",
          ) +
          ".",
      );
    }
    /** @param {number} delta */
    function resizeFields(delta){
      count+=delta;
      draw();
      document.getElementById("dataset-definition")?.dispatchEvent(new Event("input"));
    }
    const draw = () =>
      show(
        html`${heading("Define dataset")}${suggestions}
          <form id="dataset-definition"
            @input=${example}
            @submit=${submit(ctx, async (d) => {
              const s = await api("/datasets", "POST", {
                name: d.name,
                key: d.code,
                grain: d.grain,
                timeZone: d.zone,
                fields: Array.from({ length: count }, (_, i) => column(d, i)),
              });
              go((suggested?"deliveries/":"datasets/") + s.id);
            })}
          >
            <div class="row">
              ${field("Dataset name", "name")}${field("Code", "code")}${field(
                "Time zone",
                "zone",
                "UTC",
              )}${select("Observation time", "grain", [
                ["instant", "Exact instant"],
                ["day", "Local midnight"],
              ])}
            </div>
            <h2>Fields</h2>
            <p>
              Observation time is always part of the row key. Use lowercase
              codes with letters, digits and underscores. Enter timestamps in UTC. For daily rows convert the reporting zone’s midnight to UTC.
            </p>
            ${Array.from({ length: count }, (_, i) => columns(i))}
            <button
              type="button"
              @click=${() => resizeFields(1)}
            >
              Add field
            </button>
            <button
              type="button"
              ?disabled=${count === 1}
              @click=${() => resizeFields(-1)}
            >
              Remove last
            </button>
            <output class="panel">Enter a field to preview the row key.</output>
            ${suggested?html`<label class="row"><input type="checkbox" required name="confirmed">
              I checked the observation time, field types and row keys. Select the CSV again on the import screen to validate every row.</label>`:""}
            <button class="primary">Create dataset</button>
          </form>`,
      );
    draw();
    return;
  }
  const path = "/datasets/" + id;
  const schema = await api(path);
  /** @type {Item[]} */
  const fields = schema.fields;
  const writers=new Map((admin?await all(api,"/integrations"):[])
    .filter(g=>g.profile==="writer").map(g=>[g.id,g.subject]));
  /** @param {string} actor */
  const actorLabel=actor=>writers.has(actor)?writers.get(actor)+" · "+actor:actor;
  const dependencies = admin ? await all(api,"/metrics?dataset="+schema.id) : [];
  let imports = 0;
  let rejectedOnly=ctx.sub==="rejected";
  let batch = /^[0-9a-f-]{36}$/i.test(ctx.sub) ? ctx.sub : "";
  async function impact() {
    const versions = new Map(dependencies.map((m) => [m.id + "/" + m.version, m.name]));
    const hits = [];
    for (const draft of [true, false]) {
      const mode = draft ? "design" : "overview";
      const boards = await all(api, draft ? "/dashboards?draft=true" : "/dashboards");
      for (const board of boards)
        for (const page of board.design.pages)
          for (const section of page.sections)
            for (const widget of section.widgets) {
              const name = versions.get(widget.metricId + "/" + widget.metricVersion);
              if (!name) continue;
              const href = "#" + [project.id, mode, board.id, page.id].join("/");
              hits.push(html`<li>
                ${draft ? "Draft" : "Published"} ·
                <a href=${href}>${board.design.name} / ${page.name} / ${widget.title}</a>
                · ${name} v${widget.metricVersion}
              </li>`);
            }
    }
    return hits;
  }
  /** @type {Awaited<ReturnType<typeof impact>>|undefined} */
  let affected;
  let offset = 0,
    search = "",
    sort = "desc",
    iteration = 0;
  const limit = 20;
  /** @param {Item} [edit] */
  async function draw(edit) {
    const turn = ++iteration;
    const rows = await api(
      path +
        "/rows?" +
        new URLSearchParams({
          search,
          sort,
          cursor: String(offset),
          limit: String(limit),
        }),
    );
    /** @type {Item[]} */
    const history = batch
      ? await api(path + "/imports/" + batch).then(
          (receipt) => [receipt],
          (error) => { if (error.status === 404) return []; throw error; },
        )
      : await api(path + "/imports?cursor=" + imports + "&limit=" + limit+(rejectedOnly?"&rejectedOnly=true":""));
    if (turn !== iteration) return;
    show(
      html`${heading(
          schema.name,
          html`<small>${schema.timeZone} · Schema v${schema.version}</small>`,
        )}
        ${admin&&!schema.archived?html`<details class="panel"><summary>Field labels and impact</summary>
          <p>Labels change in the current dataset. Codes, links and historical metric versions stay the same.</p>
          <a href=${"#"+project.id+"/deliveries"}>Check affected metrics and publications</a>
          ${fields.map(f=>html`<form class="row" @submit=${submit(ctx,async d=>{
            if(!confirm("Change "+f.name+" to "+d.label+"?"))return;
            await api("/workspace/label-field/"+crypto.randomUUID(),"POST",
              {dataset:id,field:f.id,label:d.label,revision:schema.revision});
            ctx.refresh();
          })}>${field("Label for "+f.key,"label",f.name)}<button>Save label</button></form>`)}
        </details>`:""}
        ${!writable || schema.archived
          ? ""
          : html`<form
              class="row panel"
              @submit=${submit(ctx, async (d) => {
                /** @type {Item} */
                const body = {
                  observedAt: edit?.observedAt ?? new Date(d.observedAt + "Z").toISOString(),
                };
                for (const f of fields)
                  if (d[f.key] !== "")
                    body[f.key] =
                      f.type === "number"
                        ? measurement(d[f.key])
                        : f.type === "boolean"
                          ? d[f.key] === "true"
                          : d[f.key];
                await api(
                  path +
                    "/rows" +
                    (edit ? "/" + edit.id : "") +
                    "?schemaVersion=" +
                    schema.version,
                  edit ? "PATCH" : "POST",
                  body,
                  edit?.revision,
                );
                ctx.refresh();
              })}
            >
              ${edit ? html`<small>Observed at (UTC) · ${edit.observedAt}</small>` : field(
                "Observed at (UTC)",
                "observedAt",
                "",
                "datetime-local",
              )}
              ${fields.map((f) => {
                const value = edit?.values[f.key]?.text || "";
                return f.type === "boolean" || f.allowed.length
                  ? select(
                      f.name,
                      f.key,
                      [
                        "",
                        ...(f.type === "boolean"
                          ? ["true", "false"]
                          : f.allowed),
                      ],
                      value,
                    )
                  : field(f.name, f.key, value, f.type, f.required);
              })}
              <button class="primary">${edit ? "Save row" : "Add row"}</button
              >${edit
                ? html`<button type="button" @click=${ctx.refresh}>
                    Cancel
                  </button>`
                : ""}
            </form>`}
        <form
          class="row"
          @submit=${submit(ctx, async (d) => {
            search = d.search;
            sort = d.sort;
            offset = 0;
            await draw();
          })}
        >
          ${field("Search values", "search", search, "search", false)}
          ${select(
            "Time order",
            "sort",
            [
              ["desc", "Newest first"],
              ["asc", "Oldest first"],
            ],
            sort,
          )}<button>Search</button>
        </form>
        ${table(
          ["Observed at (UTC)", ...fields.map((f) => f.name), ""],
          rows.map((/** @type {Item} */ r) => [
            r.observedAt,
            ...fields.map((f) => r.values[f.key]?.text ?? "—"),
            !writable || schema.archived
              ? ""
              : html` <button @click=${() => run(() => draw(r))}>Edit</button>
                  <button
                    @click=${() =>
                      run(async () => {
                        if (confirm("Delete this row?")) {
                          await api(
                            path + "/rows/" + r.id,
                            "DELETE",
                            undefined,
                            r.revision,
                          );
                          await draw();
                        }
                      })}
                  >
                    Delete
                  </button>`,
          ]),
        )}
        <button
          ?disabled=${!offset}
          @click=${() =>
            run(() => {
              offset -= limit;
              return draw();
            })}
        >
          Previous
        </button>
        <button
          ?disabled=${rows.length < limit}
          @click=${() =>
            run(() => {
              offset += limit;
              return draw();
            })}
        >
          Next
        </button>
        <h2 id="import-history" tabindex="-1">Import history</h2>
        ${reconcile(ctx,schema,actorLabel)}
        <form class="row" @submit=${submit(ctx, async (d) => {
          const key = d.batch.trim();
          if (key && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(key))
            throw Error("Enter the full batch ID, including hyphens.");
          imports = 0;
          rejectedOnly=false;
          batch = key;
          await draw(edit);
        })}>
          ${field("Batch ID", "batch", batch, "search", false)}
          <button>Find receipt</button>
          ${!batch&&!rejectedOnly?html`<button type="button" @click=${()=>run(async()=>{
            imports=0;rejectedOnly=true;await draw(edit);
          })}>Rejected only</button>`:""}
          ${batch||rejectedOnly ? html`<button type="button" @click=${() => run(async () => {
            rejectedOnly=false;
            imports=0;
            batch = "";
            await draw(edit);
          })}>All imports</button>` : ""}
        </form>
        ${table(
          ["Received", rejectedOnly?"Rejected only":"Status", "Source", "Row changes", "Receipt"],
          history.map((r) => [
            date(r.at),
            html`<span class="receipt-status">${r.status}</span>`,
            r.channel,
            html`<span>${r.inserted} inserted · ${r.updated} updated · ${r.inputCountKnown===false?"Unknown":r.unchanged??0} unchanged · ${r.rejected} rejected</span>`,
            html`<details class="receipt">
              <summary>Batch ${r.batchId.slice(0, 8)}</summary>
              <p>Batch ID · ${r.batchId}</p>
              <p>Actor · ${actorLabel(r.actor)}</p>
              <p>${r.schemaVersion?"Submitted with v"+r.schemaVersion:"Original version unavailable"} · Current schema v${schema.version}</p>
              ${r.start ? html`<p>Observation range · ${date(r.start)} – ${date(r.end)}</p>` : ""}
              ${r.code ? html`<p>${r.code}${r.row ? " · Row " + r.row : ""}${r.field ? " · " + r.field : ""}</p>` : ""}
              ${r.status==="rejected"?html`<div class="work-form">
                ${r.issues?.length?html`<ul>${r.issues.map((/** @type {Item} */ i)=>
                  html`<li>Row ${i.row} · ${i.field||"Record"} · ${i.code.replaceAll("_"," ")}</li>`)}</ul>`:""}
                <p>${r.code==="review_required"?
                  "Bulk replacement blocked. Ask the team lead to review the source. A project admin or editor can apply corrections manually.":
                  "Nothing was written. Fix the source, validate again and use a new batch ID."}</p>
                <button @click=${()=>go("deliveries/"+schema.id+"/"+r.batchId+"_"+schema.version)}>Review manual import options</button>
                <button @click=${()=>go("health/inbox")}>Check quality after repair</button>
              </div>`:""}
            </details>`,
          ]),
        )}
        <button ?disabled=${!imports} @click=${()=>run(()=>{imports-=limit;return draw();})}>Newer imports</button>
        <button ?disabled=${history.length < limit} @click=${()=>run(()=>{imports+=limit;return draw();})}>Older imports</button>
        ${admin
          ? html`<details>
              <summary>Schema settings</summary>
              ${dependencies.length ? html`<p>Archived datasets cannot supply a metric. These definitions prevent archiving ·
                ${dependencies.map(m=>m.name+" v"+m.version).join(", ")}</p>
                <button @click=${() => run(async () => {
                  affected = await impact();
                  await draw(edit);
                })}>Check affected widgets</button>
                <div aria-live="polite">${affected
                  ? affected.length ? html`<ul>${affected}</ul>` : "No active widgets use these versions."
                  : ""}</div>
                <p>To replace this source, compare the new dataset with the original,
                  revise the metric, select its new version in each draft, preview and republish.
                  Historical versions keep the original dataset available.</p>` : ""}
              <form
                class="row panel"
                @submit=${submit(ctx, async (d) => {
                  await api(
                    path,
                    "PATCH",
                    { name: d.name, archived: d.archived === "yes" },
                    schema.revision,
                  );
                  ctx.refresh();
                })}
              >
                ${field("Name", "name", schema.name)}${select(
                  "Archived",
                  "archived",
                  dependencies.length ? ["no"] : ["no", "yes"],
                  schema.archived ? "yes" : "no",
                )}<button>Update</button>
              </form>
              <form
                @submit=${submit(ctx, async (d) => {
                  await api(
                    path + "/schema-versions",
                    "POST",
                    column(d, 0),
                    schema.revision,
                  );
                  ctx.refresh();
                })}
              >
                ${columns(0, true)}<button>Add optional field</button>
              </form>
            </details>`
          : ""}`,
    );
  }
  await draw();
  if(rejectedOnly||batch)document.getElementById("import-history")?.focus();
}

import { format } from "./series.js";
import { html, field, select, submit, table, heading, all } from "./ui.js";
/** @import {Context,Item} from './ui.js' */
/** @param {Context} ctx */
export async function metrics(ctx) {
  const { api, project, show, id, run, go } = ctx;
  const edit = ["admin", "editor"].includes(project.role) && !project.archived;
  const metrics = await all(api, "/metrics");
  const old = metrics.find((m) => m.key === id);
  const sets = edit
    ? (await all(api, "/datasets")).filter((s) => !s.archived)
    : [];
  let ds = sets.find((s) => s.id === old?.schema.id) || sets[0];
  /** @type {Item|undefined} */
  let preview;
  function draw() {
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
              @submit=${submit(ctx, async (d, f) => {
                const data = {
                  name: d.name,
                  key: old?.key || d.key,
                  description: d.description,
                  owner: d.owner,
                  datasetId: ds.id,
                  aggregation: d.aggregation,
                  unit: d.unit,
                  precision: Number(d.precision),
                  dimensions: new FormData(f).getAll("dimension"),
                  valueField:
                    d.aggregation === "countRows" ? null : d.valueField,
                  freshnessHours: d.freshness ? Number(d.freshness) : null,
                };
                  if (d.intent === "preview") {
                    const range = new URLSearchParams({from:d.from,to:d.to});
                    const result = await api("/metrics/preview?" + range,"POST",data);
                    f.querySelector("output")?.replaceChildren(
                      (result.points.length ? format(result.points[0].exactValue ?? result.points[0].value,result.precision) : "No observations")
                      + " " + result.unit + " · " + result.timeZone + " · proposed v" + ((old?.version || 0) + 1)
                      + (result.stale ? " · Stale" : "") + " · " + result.precision + " decimal places");
                    return;
                  }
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
                ${field("Owner", "owner", old?.owner || ctx.me.name)}${field(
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
                ${select(
                  "Calculation",
                  "aggregation",
                  ["sum", "countRows", "avg", "min", "max", "last", "prepared"],
                  old?.aggregation,
                )}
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
                Precomputed values require a single value per group. Choose
                prepared for percentiles.
              </p>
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
      ${table(
        ["Metric", "Code", "Version", "Calculation", "Unit", ...(ctx.me.publicView ? [] : ["Owner"]), ""],
        metrics.map((m) => [
          m.name,
          m.key,
          m.version,
          m.aggregation,
          m.unit,
          ...(ctx.me.publicView ? [] : [m.owner]),
          html`<button
              @click=${() => {
                preview = m;
                draw();
              }}
            >
              Preview
            </button>
            ${edit && metrics.find((x) => x.key === m.key) === m
              ? html`<button @click=${() => go("metrics/" + m.key)}>
                  Revise
                </button>`
              : ""}`,
        ]),
      )}
      ${preview
        ? html`<form
            class="panel row"
            @submit=${submit(ctx, async (d) => {
              const data = await api(
                "/metrics/" +
                  preview?.key +
                  "/values?" +
                  new URLSearchParams({ ...d, version: preview?.version }),
              );
              if (preview && preview.key === data.metricKey && preview.version === data.version) {
                preview.result = data;
                draw();
              }
            })}
          >
            <b>${preview.name} v${preview.version}</b>${field(
              "From",
              "from",
              new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
              "date",
            )}
            ${field(
              "Until (exclusive)",
              "to",
              new Date(Date.now() + 86400000).toISOString().slice(0, 10),
              "date",
            )}<button>Calculate</button>
            <output
              >${preview.result
                ? (preview.result.points.length ? format(preview.result.points[0].exactValue ?? preview.result.points[0].value,preview.result.precision) : "No observations") +
                  " " +
                  preview.unit
                : ""}</output
            >
          </form>`
        : ""}`,
    );
  }
  draw();
}

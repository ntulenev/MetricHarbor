import {explain} from "./views.js";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { chartData, format, canLabelLines, groupLabel } from "./series.js";
import { html, render, table, date } from "./ui.js";
echarts.use([
  BarChart,
  LineChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  SVGRenderer,
]);
/** @import {Item,Context} from './ui.js' */
/** @param {Item} widget */
export function widgetColor(widget) {
  return widget.color || getComputedStyle(document.documentElement)
    .getPropertyValue(widget.type === "bar" ? "--chart-bar" : "--chart-line").trim();
}

/** @param {HTMLElement} target @param {Item} w @param {Item} m @param {Context} ctx @param {Item} period @param {Item|null} draft @param {number} revision @param {AbortSignal} signal @param {()=>void} publicationChanged @param {Item[]} metrics @param {Promise<Item|null>|null} combined */
export async function fill(target, w, m, ctx, period, draft, revision, signal, publicationChanged, metrics, combined) {
  try {
    render(html`<p>Loading…</p>`, target);
    const filters = Object.entries(period).filter(
      ([k, v]) => v && k.startsWith("filter."),
    );
    const params = new URLSearchParams({
      from: w.from || period.from,
      to: w.to || period.to,
      version: String(w.metricVersion),
      interval: w.interval,
    });
    if (w.groupBy) params.set("groupBy", w.groupBy);
    /** @param {string} id */
    const key = (id) =>
      m.schema.fields.find((/** @type {Item} */ f) => f.id === id)?.key;
    for (const [k, v] of filters)
      if (k === "filter." + w.filterField && key(w.filterField)) params.set("filter." + key(w.filterField), v);
    if (!draft) params.set("publication", String(revision));
    const path = "/dashboards/" + ctx.id + "/widgets/" + w.id + (draft ? "/preview" : "/data");
    const page=combined?await combined:null;
    if(signal.aborted)return;
    const data = page?.[w.id] ?? await ctx.api(path + "?" + params, draft ? "POST" : "GET",
      draft || undefined, draft ? revision : undefined, signal);
    if (signal.aborted) return;
    /** @type {Item[]} */
    const points = data.points;
    const values = () => table(
      ["Period", "Group", data.unit],
      points.map((p) => [
        p.date || "Total",
        w.groupBy ? groupLabel(p.group) : "All",
        format(p.exactValue ?? p.value, data.precision),
      ]),
    );
    const chart = ["line", "bar"].includes(w.type);
    render(
      html`${!points.length
          ? html`<p>
              ${data.emptyIntersection ? "Page and widget filters conflict" : Object.keys(data.filters).length
                ? "No matching data"
                : "No observations in this period"}
            </p>`
          : chart
            ? html`<div class="chart-key" hidden></div>
                <div class="plot" role="img" aria-label=${w.title + " (" + data.unit + ")"}></div>
                <details @toggle=${(/** @type {Event} */ event) => {
                  const panel = /** @type {HTMLDetailsElement} */ (event.currentTarget);
                  const slot = panel.querySelector(".values");
                  if (panel.open && slot && !slot.childElementCount && !signal.aborted)
                    render(values(), /** @type {HTMLElement} */ (slot));
                }}>
                  <summary>View values</summary>
                  <div class="values"></div>
                </details>`
            : w.type === "kpi"
              ? html`<div class="kpi">
                  ${format(points[0].exactValue ?? points[0].value, data.precision)}
                  <span>${data.unit}</span>
                </div>`
              : values()}
        <small
          >${data.stale ? "Stale · " : ""}Last delivery ${date(data.lastImportedAt)}${data.lastChangedAt && data.lastChangedAt !== data.lastImportedAt ? " · Edited " + date(data.lastChangedAt) : ""} ·
          v${data.version} ${explain(ctx,w,m,data,revision,metrics)}</small>`,
      target,
    );
    const node = /** @type {HTMLElement|null} */ (
      target.querySelector(".plot")
    );
    if (!node) return;
    const { labels, series: groups } = chartData(data, w);
    const exact = new Map(points.map(p => [
      JSON.stringify([w.groupBy ? groupLabel(p.group) : data.unit, p.date || ""]),
      p.exactValue ?? p.value,
    ]));
    const groupLimit = 4;
    let offset = 0;
    let series = groups.slice(0,groupLimit);
    const dayLabel = new Intl.DateTimeFormat("en", {
      month: "short", day: data.interval === "month" ? undefined : "numeric", timeZone: "UTC",
    year: data.interval === "month" || data.from.slice(0,4) !== data.to.slice(0,4) ? "2-digit" : undefined,
    });
    const graph = echarts.init(node, null, { renderer: "svg" });
    const keyRow = /** @type {HTMLElement} */ (target.querySelector(".chart-key"));
    const hidden = new Set();
    const direct = () => groups.length <= groupLimit && w.type === "line" && !hidden.size &&
      canLabelLines(series, node.clientWidth, target.clientHeight);
    let inline = direct();
    const drawChart = () => {
      const theme = getComputedStyle(node),
        ink = theme.getPropertyValue("--muted");
      const palette = [widgetColor(w), ...["--chart-coral", "--chart-violet", "--chart-gold"]
        .map((key) => theme.getPropertyValue(key).trim())];
      // The key has its own layout box. It cannot cover a tick or a data point.
      keyRow.hidden = inline || groups.length === 1;
      if (!keyRow.hidden) {
        /** @param {number} delta */
        function groupPage(delta) {
          offset += delta;
          hidden.clear();
          series = groups.slice(offset,offset+groupLimit);
          drawChart();
        }
        render(html`${groups.length > groupLimit ? html`
          <button aria-label="Previous groups" ?disabled=${!offset}
            @click=${()=>groupPage(-groupLimit)}>‹</button>
          <span aria-live="polite">Groups ${offset+1}–${offset+series.length} of ${groups.length}</span>
          <button aria-label="Next groups" ?disabled=${offset+groupLimit>=groups.length}
            @click=${()=>groupPage(groupLimit)}>›</button>` : ""}
          ${series.map((s, i) => html`
          <button type="button" aria-pressed=${!hidden.has(s.name)}
            @click=${() => {
              if (hidden.has(s.name)) hidden.delete(s.name);
              else if (hidden.size < series.length - 1) hidden.add(s.name);
              else hidden.clear();
              drawChart();
            }}>
            <span class=${w.type === "bar" ? "bar-key" : "line-key"}
              style=${"color:" + palette[i % palette.length] + (w.type === "line" ? ";border-top-style:"+["solid","dashed","dotted"][i%3] : "")}></span>${s.name}
          </button>`)}`, keyRow);
      }
      graph.setOption({
        animation: false,
        color: palette,
        textStyle: { fontFamily: "system-ui", color: ink },
        grid: { left: 12, right: inline ? 100 : 27, top: 32, bottom: 6, containLabel: true },
        tooltip: {
          trigger: "axis", renderMode: "richText", confine: true,
          backgroundColor: theme.getPropertyValue("--panel"),
          borderColor: theme.getPropertyValue("--line"),
          textStyle: { color: theme.getPropertyValue("--ink") },
        },
        legend: {
          show: false,
          selected: Object.fromEntries(series.map((s) => [s.name, !hidden.has(s.name)])),
        },
        xAxis: {
          type: "category",
          data: labels,
          boundaryGap: w.type === "bar" || labels.length === 1,
          axisLine: { lineStyle: { color: theme.getPropertyValue("--axis") } },
          axisLabel: {
            color: ink,
            margin: 15,
            overflow: "truncate",
            width: data.interval === "hour" ? 120 : 84,
            hideOverlap: true,
            formatter: (/** @type {string} */ label) =>
              data.interval !== "total" && /^\d{4}-\d{2}-\d{2}$/.test(label)
                ? dayLabel.format(new Date(label))
                : label,
          },
        },
        yAxis: {
          type: "value",
          name: data.unit,
          nameTextStyle: { color: ink, align: "left", width: Math.max(100, node.clientWidth - 80), overflow: "truncate" },
          axisLabel: { color: ink },
          splitLine: { lineStyle: { color: theme.getPropertyValue("--line") } },
        },
        series: series.map((s, i) => ({
          ...s,
          tooltip: {
            valueFormatter: (/** @type {unknown} */ value, /** @type {number} */ index) => {
              const key = data.interval === "total" ? [labels[index], ""] : [s.name, labels[index]];
              return format(exact.get(JSON.stringify(key)) ?? value, data.precision);
            },
          },
          barMaxWidth: 56,
          symbol: ["circle", "diamond", "rect", "triangle"][i % 4],
          symbolSize: 7,
          itemStyle: { color: palette[i % palette.length], borderRadius: [3, 3, 0, 0] },
          lineStyle: { width: 2.5, type: ["solid", "dashed", "dotted"][i % 3] },
          endLabel: {
            show: inline,
            formatter: () => String(s.name),
            color: theme.getPropertyValue("--ink"),
            fontWeight: 600, fontSize: 13, distance: 9, width: 88, overflow: "truncate",
          },
        })),
      }, {notMerge:true});
    };
    drawChart();
    window.addEventListener("harbor-theme", drawChart, { signal });
    const observer = new ResizeObserver(() => {
      if (graph.getWidth() !== node.clientWidth || graph.getHeight() !== node.clientHeight)
        graph.resize();
      if (direct() !== inline) {
        inline = direct();
        drawChart();
      }
    });
    observer.observe(node);
    signal.addEventListener(
      "abort",
      () => {
        observer.disconnect();
        graph.dispose();
      },
      { once: true },
    );
  } catch (e) {
    if (!signal.aborted && !draft && e instanceof Error && e.message === "stale revision") {
      publicationChanged();
      return;
    }
    if (!signal.aborted)
      render(
        html`<p>
          ${e instanceof Error && e.message === "too many points" ? "Too many points. Use a shorter range or limit the groups." : e instanceof Error && e.message === "stale revision" ? html`Publication changed. <button @click=${ctx.refresh}>Reload dashboard</button>` : e instanceof Error ? e.message : "Unable to load this widget"}
        </p>`,
        target,
      );
  }
}

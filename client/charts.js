import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { chartData, format } from "./series.js";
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
/** @param {HTMLElement} target @param {Item} w @param {Item} m @param {Context} ctx @param {Item} period @param {boolean} draft @param {AbortSignal} signal */
export async function fill(target, w, m, ctx, period, draft, signal) {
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
      if (k === "filter." + key(w.filterField)) params.set(k, v);
    if (draft && w.localField) {
      const k = "filter." + key(w.localField);
      if (params.has(k) && params.get(k) !== w.localValue) {
        render(html`<p>No matching data</p>`, target);
        return;
      }
      params.set(k, w.localValue);
    }
    const path = draft
      ? "/metrics/" + m.key + "/values"
      : "/dashboards/" + ctx.id + "/widgets/" + w.id + "/data";
    const data = await ctx.api(path + "?" + params);
    if (signal.aborted) return;
    /** @type {Item[]} */
    const points = data.points;
    const values = table(
      ["Period", "Group", data.unit],
      points.map((p) => [
        p.date || "Total",
        p.group || "All",
        format(p.value, data.precision),
      ]),
    );
    const chart = ["line", "bar"].includes(w.type);
    render(
      html`${!points.length
          ? html`<p>
              ${Object.keys(data.filters).length
                ? "No matching data"
                : "No observations in this period"}
            </p>`
          : chart
            ? html`<div class="plot"></div>
                <details>
                  <summary>View values</summary>
                  ${values}
                </details>`
            : w.type === "kpi"
              ? html`<div class="kpi">
                  ${format(points[0].value, data.precision)}
                  <span>${data.unit}</span>
                </div>`
              : values}
        <small
          >${data.stale ? "Stale · " : ""}Updated ${date(data.lastImportedAt)} ·
          v${data.version}</small
        >`,
      target,
    );
    const node = /** @type {HTMLElement|null} */ (
      target.querySelector(".plot")
    );
    if (!node) return;
    const { labels, series } = chartData(data, w);
    const graph = echarts.init(node, null, { renderer: "svg" });
    const theme = getComputedStyle(node),
      ink = theme.getPropertyValue("--muted");
    graph.setOption({
      animationDuration: 320,
      color: [w.color || "#11988b", "#5376d4", "#d89636", "#9f6fc3"],
      textStyle: { fontFamily: "system-ui", color: ink },
      grid: { left: 12, right: 14, top: 36, bottom: 8, containLabel: true },
      tooltip: { trigger: "axis", renderMode: "richText" },
      legend: { top: 0, right: 8, type: "scroll", textStyle: { color: ink } },
      xAxis: {
        type: "category",
        data: labels,
        axisLabel: { color: ink, hideOverlap: true },
      },
      yAxis: {
        type: "value",
        name: data.unit,
        axisLabel: { color: ink },
        splitLine: { lineStyle: { color: theme.getPropertyValue("--line") } },
      },
      series: series.map((s) => ({
        ...s,
        barMaxWidth: 56,
        symbolSize: 6,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
        lineStyle: { width: 3 },
        areaStyle: w.type === "line" ? { opacity: 0.08 } : undefined,
      })),
    });
    const observer = new ResizeObserver(() => graph.resize());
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
    if (!signal.aborted)
      render(
        html`<p>
          ${e instanceof Error ? e.message : "Unable to load this widget"}
        </p>`,
        target,
      );
  }
}

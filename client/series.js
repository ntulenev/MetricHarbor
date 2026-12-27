/** @import {Item} from './ui.js' */
/** @param {Item} result @param {Item} widget */
export function chartData(result, widget) {
  /** @type {Item[]} */
  const points = result.points;
  const names = [...new Set(points.map((p) => p.group ?? result.unit))];
  const buckets = [
    ...new Set(points.map((p) => p.date ?? p.group ?? result.unit)),
  ];
  const timeline = points.some((p) => p.date);
  const labels =
    timeline && result.interval === "day"
      ? days(result.from, result.to)
      : buckets;
  return {
    labels,
    series: (timeline ? names : [result.unit]).map((name) => ({
      name,
      type: widget.type,
      data: labels.map(
        (x) =>
          points.find((p) =>
            timeline
              ? p.date === x && (p.group ?? result.unit) === name
              : (p.group ?? result.unit) === x,
          )?.value ?? null,
      ),
    })),
  };
}
/** @param {string} from @param {string} to */
function days(from, to) {
  const days = [];
  for (
    let day = Date.parse(from);
    day < Date.parse(to) && days.length < 4000;
    day += 86400000
  )
    days.push(new Date(day).toISOString().slice(0, 10));
  return days;
}
/** @param {number|null} value @param {number} precision */
export const format = (value, precision) =>
  value == null
    ? "No value"
    : value.toLocaleString("en-US", {
        minimumFractionDigits: precision,
        maximumFractionDigits: precision,
      });

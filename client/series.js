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

/**
 * Reserve a right margin for short labels only when all lines end in the
 * last bucket and have enough vertical separation on a zero-based axis.
 * @param {{ name: string, data: (number|null)[] }[]} series
 * @param {number} width
 * @param {number} height
 */
export function canLabelLines(series, width, height) {
  const minimumWidth = 440;
  const labelHeight = 22;
  const axesAndFooter = 120;
  if (width < minimumWidth || series.length < 2 || series.length > 4) return false;
  /** @type {number[]} */
  const ends = [];
  let low = 0, high = 0;
  for (const { name, data } of series) {
    const end = data.at(-1);
    if (!name || name.length > 10 || end == null || data.length < 2) return false;
    ends.push(end);
    for (const value of data) {
      if (value == null) continue;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  // Allow for rounding outwards to the next tick on each side.
  const range = (high - low) * 1.5;
  ends.sort((a, b) => a - b);
  return range > 0 && ends.slice(1).every((end, i) =>
    (end - ends[i]) * (height - axesAndFooter) >= labelHeight * range);
}

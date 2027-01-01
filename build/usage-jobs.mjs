import assert from "node:assert/strict";
import {dayTotal} from "./reference-values.mjs";
import {ranges} from "./usage-values.mjs";

// Keep this diagnostic tied to the same calendar and generator as the capacity seed.
const dayMs = 86_400_000;
const firstDay = Date.UTC(2026, 0, 1);
const endDay = Date.UTC(2029, 0, 1);
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const amount = (dataset, ms) => dayTotal(0, dataset, (ms - firstDay) / dayMs);
const alertKey = "events_01";
const monitorMs = 60_000;
const setupLeadMs = 6_000;
const backupLeadMs = 3_000;
const waveLeadMs = 1_150;

function checkDraft(draft, board, view) {
  assert.equal(draft.status, "draft");
  assert.equal(draft.dashboard, board.id);
  assert.equal(draft.page, board.page);
  assert.equal(draft.publication, board.revision);
  assert.equal(draft.viewName, view.name);
  assert.equal(board.widgets.length, 8);
  assert.equal(draft.readings.length, 8);
  // Scheduled captures use the preceding complete UTC month, not the saved fixed range.
  const captured = new Date(draft.capturedAt);
  const year = captured.getUTCFullYear(), month = captured.getUTCMonth();
  const from = Date.UTC(year, month - 1, 1), to = Date.UTC(year, month, 1);
  assert.equal(draft.selection.from, iso(from));
  assert.equal(draft.selection.to, iso(to));
  assert.ok(from >= firstDay && to <= endDay, "Review period outside the synthetic calendar");
  let points = 0;
  for (const [index, widget] of board.widgets.entries()) {
    const reading = draft.readings.find(item => item.widget === widget.id);
    assert.ok(reading, "Missing scheduled reading");
    const {data} = reading;
    assert.equal(data.unit, "events");
    assert.equal(data.version, 1);
    assert.equal(data.interval, index ? "day" : "total");
    assert.equal(data.from, iso(from));
    assert.equal(data.to, iso(to));
    const expected = [];
    for (let ms = from; ms < to; ms += dayMs) expected.push([iso(ms), amount(index, ms)]);
    if (index === 0) {
      assert.equal(data.points.length, 1);
      assert.equal(data.points[0].exactValue, String(expected.reduce((sum, [, n]) => sum + n, 0)));
    } else {
      assert.deepEqual(data.points.map(p => [p.date, p.exactValue]),
        expected.map(([date, value]) => [date, String(value)]));
    }
    points += data.points.length;
  }
  return {from:iso(from), to:iso(to), widgets:draft.readings.length, checkedPoints:points};
}

// The host and the browser runner share a clock. These are point-in-time observations
// within each job, not estimates of transaction duration or proof of a database wait.
function activity(stamp, tick, {samples, imports, backups}) {
  const at = Date.parse(stamp) - performance.timeOrigin;
  assert.ok(Number.isFinite(at));
  // Date.parse loses fractional milliseconds. Exclude ambiguous interval edges.
  const underway = s => s.project === 0 && s.start <= at && at + 1 <= s.end;
  const writes = imports.filter(s => s.project === 0);
  return {
    atMs:Math.round(at), tickOffsetMs:Math.round(at - tick),
    activeReaders:samples.filter(underway).length,
    backupCapture:backups.some(underway),
    writerWindow:writes.length > 0 && writes[0].start <= at && at + 1 <= writes.at(-1).end,
    importInFlight:writes.some(underway),
    importEdge:writes.some(w => !underway(w) && w.start < at + 1 && w.end > at)
  };
}

export async function prepareJobs({projects, api, ticks, sleep, record}) {
  const project = projects[0];
  assert.equal(project.index, 0);
  const {board:slot, from, to} = ranges.quarter;
  const board = project.boards[slot];
  const root = project.p;
  const view = await api(root + "/views", {
    name:"Scheduled activity", dashboard:board.id, page:board.page, publication:board.revision,
    team:true, default:false, selection:{from, to, period:"fixed", filters:[]}
  });
  const review = root + "/reviews", alerts = root + "/alerts";
  const watch = alerts + "/" + alertKey + "/1";
  const waitUntil = async at => {
    const remaining = at - ticks();
    if (remaining > 0) await sleep(remaining);
  };
  let tick, armedAt, waveAt;
  async function arm(readyAt) {
    assert.ok(Number.isFinite(readyAt) && readyAt <= ticks());
    assert.equal(tick, undefined, "Each run needs a fresh review period");
    // Both periodic workers start at host startup. Skip a boundary if the control
    // case finished too close to it. Do not enable either worker before that tick.
    const cycles = Math.ceil((ticks() + setupLeadMs - readyAt) / monitorMs);
    tick = readyAt + cycles * monitorMs;
    await waitUntil(tick - setupLeadMs);
    const scheduled = await api(review + "/" + view.id, {
      frequency:"monthly", enabled:true, viewRevision:view.revision, publication:view.publication
    }, 1, "PUT");
    assert.equal(scheduled.status, "scheduled");
    const rule = {kind:"above", threshold:100, enabled:true, severity:"warning",
      windowDays:1, consecutive:1, recovery:1};
    const initial = await api(watch + "/rule", rule, 1, "PUT");
    assert.equal(initial.state, "waiting");
    armedAt = ticks();
    await waitUntil(tick - backupLeadMs);
    return async () => {
      await waitUntil(tick - waveLeadMs);
      waveAt = ticks();
    };
  }

  async function verify(intervals) {
    assert.ok(Number.isFinite(waveAt), "Start the measured wave before checking workers");
    // Poll only after the measured waves. Never force the scan with /alerts/check.
    const deadline = ticks() + 10_000;
    let schedule, evaluated;
    do {
      schedule = (await api(review)).find(s => s.view === view.id);
      evaluated = (await api(alerts)).find(a => a.key === alertKey && a.version === 1);
      if (schedule?.draft && evaluated?.reading) break;
      await sleep(250);
    } while (ticks() < deadline);
    const timing = {targetTickMs:Math.round(tick), armedMs:Math.round(armedAt), waveMs:Math.round(waveAt)};
    if (!schedule?.draft || !evaluated?.reading) {
      record("jobEvidence", {...timing, prepared:!!schedule?.draft, evaluated:!!evaluated?.reading,
        outcome:"inconclusive"});
      throw Error("Scheduled work did not finish in the diagnostic window");
    }
    assert.equal(schedule.status, "prepared");
    const draft = await api(root + "/editions/" + schedule.draft);
    const readings = checkDraft(draft, board, view);
    assert.equal(schedule.lastPeriod, readings.to);
    const raised = (await api(watch + "/history")).filter(event => event.kind === "raised");
    assert.equal(raised.length, 1, "Expected one background alert transition");
    assert.equal(evaluated.state, "open");
    const day = Date.parse(raised[0].at.slice(0, 10)) - dayMs;
    assert.ok(day >= firstDay && day < endDay, "Alert day outside the synthetic calendar");
    assert.equal(evaluated.reading.day, iso(day));
    assert.equal(evaluated.reading.value, amount(1, day));
    assert.deepEqual(raised[0].watch.reading, evaluated.reading);
    const capture = activity(draft.capturedAt, tick, intervals);
    const transition = activity(raised[0].at, tick, intervals);
    const covered = [capture, transition].every(event =>
      event.activeReaders > 0 && event.backupCapture && event.writerWindow);
    const result = {...timing, review:{...readings, ...capture},
      alert:{day:iso(day), value:evaluated.reading.value, ...transition},
      outcome:covered ? "observed" : "inconclusive"};
    record("jobEvidence", result);
    return result;
  }
  return {arm, verify};
}

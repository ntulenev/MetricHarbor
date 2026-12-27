import { request } from "node:http";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function importChecks({ api, sql, origin, bearer, p, metric }) {
  const schema = await api(
    p + "/datasets",
    {
      key: "events",
      name: "Events",
      timeZone: "Europe/Oslo",
      grain: "instant",
      fields: [
        {
          name: "Count",
          key: "count",
          type: "number",
          required: false,
          keyPart: false,
        },
      ],
    },
    201,
  );
  const path = p + "/datasets/" + schema.id;
  const url = path + "/imports";
  const send = (body, status) => api(url, body, status);
  const batch = (rows) => ({ batchId: randomUUID(), schemaVersion: 1, rows });
  const hours = (start, n) =>
    Array.from({ length: n }, (_, i) => ({
      observedAt: new Date(Date.parse(start) + i * 3600000).toISOString(),
      count: 1,
    }));
  const days = batch([
    ...hours("2028-03-25T22:00Z", 25),
    ...hours("2028-10-28T21:00Z", 27),
  ]);
  const receipts = await Promise.all([send(days), send(days)]);
  assert.deepEqual(receipts[0], receipts[1]);
  await api(
    p + "/metrics",
    { ...metric, key: "events", datasetId: schema.id, dimensions: [] },
    201,
  );
  const read = p + "/metrics/events/values?from=";
  for (const [start, end, total] of [
    ["03-26", "03-27", 23],
    ["10-29", "10-30", 25],
  ]) {
    const q = read + "2028-" + start + "&to=2028-" + end;
    assert.equal((await api(q)).points[0].value, total);
    const values = (await api(q + "&interval=hour")).points;
    assert.equal(values.length, Math.min(24, total));
    assert.equal(
      values.find((p) => p.date.endsWith("02:00"))?.value,
      total === 25 ? 2 : undefined,
    );
  }
  const large = batch(hours("2027-01-01T00:00Z", 1000));
  await send({ ...large, rows: [...large.rows, days.rows[0]] }, 413);
  assert.equal((await send(large)).inserted, 1000);
  const raw = (body, signal) =>
    fetch(origin + "/api/v1" + url, {
      method: "POST",
      headers: {
        authorization: "Bearer " + bearer,
        "content-type": "application/json",
      },
      body,
      signal,
    });
  const empty = batch([{ observedAt: "2026-01-01T12:00:00Z", count: null }]);
  const padded = JSON.stringify(empty).padEnd(2097152, " ");
  // Ask the server for permission before transmitting a body larger than its limit.
  // Sending the entire body while Kestrel closes the connection races the 413 on Windows.
  const refused = await new Promise((resolve,reject) => {
    const req = request(origin + "/api/v1" + url, {
      method:"POST",
      headers:{authorization:"Bearer "+bearer, "content-type":"application/json",
        expect:"100-continue", "content-length":Buffer.byteLength(padded)+1},
    }, response => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", chunk=>text+=chunk);
      response.on("end",()=>resolve({status:response.statusCode, data:JSON.parse(text)}));
    });
    req.on("error",reject);
    req.on("continue",()=>req.end(padded+" "));
    req.flushHeaders();
  });
  assert.equal(refused.status,413);
  assert.equal(refused.data.code,"too_large");
  const bounded = await raw(padded);
  assert.equal(bounded.status,200);
  assert.equal((await bounded.json()).status,"accepted");
  assert.equal(
    (await api(read + "2026-01-01&to=2026-01-02")).points[0].value,
    null,
  );
  for (const count of [1e-13, 1e15])
    await send(batch([{ ...empty.rows[0], count }]), 422);
  const failed = batch(hours("2029-01-01T00:00Z", 2));
  const baseline = () =>
    sql(
      "select count(*) from observations;select count(*) from import_batches;",
    );
  const original = baseline();
  sql(`create function test_failure() returns trigger language plpgsql as $$
    begin raise exception 'test storage failure'; end $$;
    create trigger test_failure before insert on import_batches for each row execute function test_failure();`);
  await send(failed, 500);
  assert.equal(baseline(), original);
  sql(`create or replace function test_failure() returns trigger language plpgsql as $$
    begin perform pg_sleep(4); return new; end $$;`);
  const stop = new AbortController();
  const pending = raw(JSON.stringify(failed), stop.signal);
  await new Promise((resolve) => setTimeout(resolve, 300));
  stop.abort();
  await assert.rejects(pending, /abort/i);
  sql(
    "drop trigger test_failure on import_batches;drop function test_failure();",
  );
  assert.equal(baseline(), original);
  await send(failed);
  await api(
    path + "/schema-versions",
    {
      key: "region",
      name: "Region",
      type: "text",
      required: false,
      keyPart: false,
    },
    200,
    "POST",
    1,
  );
  assert.deepEqual(await send(days), receipts[0]);
  await send(batch(days.rows), 409);
  assert.equal(
    (await send({ ...batch(days.rows), schemaVersion: 2 })).updated,
    52,
  );
  console.log(
    "Calendar, atomic failure, cancellation, limits and schema evolution passed",
  );
}

import assert from "node:assert/strict";
import { isolated } from "../build/isolated.mjs";
await isolated(async ({ origin, token }) => {
  async function api(sub, path, method = "GET", body, rev) {
    return fetch(origin + "/api/v1" + path, {
      method,
      headers: {
        authorization: "Bearer " + (await token(sub)),
        "content-type": "application/json",
        ...(rev ? { "if-match": '"' + rev + '"' } : {}),
      },
      body: JSON.stringify(body),
    });
  }
  const me = async (s) => {
    const r = await api(s, "/me");
    assert.equal(r.status, 200, await r.clone().text());
    return (await r.json()).account;
  };
  const a = await me("owner"),
    b = await me("operator"),
    c = await me("reader");
  assert.equal(a.portal, true);
  assert.equal(c.portal, false);
  const create = async (slug, admin) =>
    (
      await api("owner", "/projects", "POST", { slug, name: slug, admin })
    ).json();
  const one = await create("engineering", a.id),
    two = await create("store", b.id);
  assert.ok(one.id && two.id, JSON.stringify(one));
  const path = "/projects/" + one.id + "/members/";
  assert.equal(
    (await api("owner", path + a.id, "DELETE", null, 1)).status,
    409,
  );
  assert.equal(
    (await api("owner", path + b.id, "PUT", { role: "admin" }, 1)).status,
    200,
  );
  const responses = await Promise.all(
    [a, b].map((u) =>
      api(u === a ? "owner" : "operator", path + u.id, "DELETE", null, 2),
    ),
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 412]);
  assert.equal(
    (await (await api("owner", path.slice(0, -1))).json()).length,
    1,
  );
  assert.equal((await api("reader", path.slice(0, -1))).status, 404);
  const store = "/projects/" + two.id;
  const assignment = store + "/members/" + a.id;
  assert.equal(
    (await api("owner", assignment, "PUT", { role: "viewer" }, 1)).status,
    404,
  );
  assert.equal(
    (
      await api(
        "owner",
        store + "/anonymous-viewer",
        "PUT",
        { enabled: true },
        1,
      )
    ).status,
    404,
  );
  const transfer = store + "/administrators/" + b.id + "/transfer/";
  assert.equal(
    (await api("owner", transfer + a.id, "POST", null, 1)).status,
    403,
  );
  assert.equal(
    (await api("owner", transfer + c.id, "POST", null, 1)).status,
    200,
  );
  assert.equal((await api("operator", store + "/dashboards")).status, 404);
  assert.equal(
    (await api("reader", assignment, "PUT", { role: "viewer" }, 2)).status,
    200,
  );
  assert.equal((await (await api("owner", store)).json()).role, "viewer");
  assert.equal(
    (await api("owner", assignment, "PUT", { role: "admin" }, 3)).status,
    403,
  );
  assert.equal(
    (await api("owner", "/users/" + c.id, "PATCH", { blocked: true }, 1))
      .status,
    409,
  );
  assert.equal((await api("reader", store + "/dashboards")).status, 200);
  console.log("Directory and concurrent membership checks passed");
});

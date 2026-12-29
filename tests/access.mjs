import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { isolated } from "../build/isolated.mjs";
await isolated(async ({ origin, token, sql }) => {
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
  const scoped = "/projects/" + two.id + "/users";
  const directory = async (path) => (await api("operator", path)).json();
  const projectPath = "/projects/" + two.id;
  assert.deepEqual(await directory(projectPath), (await directory("/projects"))[0]);
  assert.equal((await api("operator", "/projects/" + one.id)).status, 404);
  assert.equal((await api("reader", projectPath)).status, 404);
  assert.equal((await (await api("owner", projectPath)).json()).id, two.id);
  assert.deepEqual(await directory(scoped), [{id:b.id, name:b.name}]);
  assert.deepEqual(await directory(scoped+"?id="+c.id), [{id:c.id, name:c.name}]);
  const unassigned = await me("editor");
  for (const blocked of [true,false]) {
    const r = await api("owner","/users/"+unassigned.id,"PATCH",{blocked},blocked ? 1 : 2);
    assert.equal(r.status,200);
    if (blocked) {
      assert.deepEqual(await directory(scoped+"?id="+unassigned.id), []);
      assert.equal((await api("editor",projectPath+"/dashboards")).status,403);
    }
  }
  assert.equal(sql("select string_agg(action,',' order by id) from installation_audit"),"block,unblock");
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
  assert.equal((await api("reader", store+"/audit?from=2020-01-02&to=2020-01-01")).status,400);
  assert.deepEqual(await (await api("reader",store+"/audit?to=2000-01-01")).json(),[]);
  const dashboardRead = await api("reader", store + "/dashboards");
  assert.equal(dashboardRead.status, 200);
  // Advisory lock, current member access and published boards.
  assert.match(dashboardRead.headers.get("server-timing"), /sql;desc="3"/);
  const meta=store+"/settings";
  const before=await (await api("reader",meta)).json();
  const candidate={name:"Requests",description:"A private workspace",landing:"",zone:"Europe/Oslo"};
  assert.equal((await api("reader",meta,"PUT",{...candidate,landing:"missing"},before.revision)).status,400);
  const proposed=await (await api("reader",meta,"PUT",candidate,before.revision)).json();
  assert.equal(proposed.preferences.name,before.preferences.name);
  assert.equal(proposed.request,"Requests");
  const winners=await Promise.all(["Orders","Sales"].map(name=>
    api("owner",meta,"PUT",{...candidate,name},proposed.revision)));
  assert.deepEqual(winners.map(r=>r.status).sort(),[200,412]);
  const after=await (await api("reader",meta)).json();
  assert.equal(after.request,null);
  assert.equal((await (await api("reader","/projects")).json()).find(p=>p.id===two.id)?.zone??"UTC","Europe/Oslo");
  assert.equal(after.revision,before.revision+2);
  assert.ok(["Orders","Sales"].includes(after.preferences.name));
  assert.equal((await (await api("owner","/projects/"+one.id)).json()).name,one.name);
  const changeOwner = readFileSync("src/Persistence/Recovery/transfer-owner.sql","utf8");
  const recover = (oldId,newId) => sql("\\set current_owner "+oldId+"\n\\set next_owner "+newId+"\n"+changeOwner);
  assert.throws(()=>recover(b.id,a.id));
  recover(a.id,unassigned.id);
  assert.equal((await api("owner","/users")).status,403);
  assert.equal((await api("editor","/users")).status,200);
  assert.equal(sql("select count(*) from installation_audit where action='owner.transfer'"),"1");
  console.log("Directory and concurrent membership checks passed");
});

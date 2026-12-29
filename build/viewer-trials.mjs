import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {dirname, join, resolve} from "node:path";
import {publishManifest} from "./publish-manifest.mjs";

// Only compare local builds of the same version and schema. Migration and fixture
// verification belong to the seed host. All subsequent trials are read-only loads.
export function trials(seed, directories, sameUi = false) {
  const [control, ...candidates] = sameUi ? directories : [dirname(seed), ...directories];
  assert.ok(candidates.length > 0 && candidates.length <= 2, "Supply one or two publish directories");
  let version, baseline;
  const builds = [control, ...candidates].map((path, index) => {
    const root = resolve(path);
    const {sha256:hash, files} = publishManifest(root);
    assert.ok(files.some(f => f.path === "MetricHarbor.dll"));
    const assets = files.filter(f => /^wwwroot\/[^/]+\.(?:js|css|html)$/.test(f.path));
    assert.ok(assets.some(f => f.path === "wwwroot/app.js"));
    if (sameUi) {
      baseline ??= assets;
      assert.deepEqual(assets, baseline, "Reporting trials require the same UI");
    }
    const verify = async origin => {
      assert.equal(publishManifest(root).sha256, hash, "Publish changed between trials");
      const tag = (await (await fetch(origin + "/version")).json()).tag;
      assert.ok(tag);
      version ??= tag;
      assert.equal(tag, version);
      for (const file of assets) {
        const r = await fetch(origin + file.path.slice("wwwroot".length));
        assert.ok(r.ok);
        const body = Buffer.from(await r.arrayBuffer());
        assert.equal(createHash("sha256").update(body).digest("hex"), file.sha256);
      }
    };
    return {name:index ? "candidate" + index : "control", dll:join(root, "MetricHarbor.dll"),
      hash, cached:true, verify};
  });
  assert.equal(new Set(builds.map(b => b.hash)).size, builds.length, "Duplicate publish");
  return [...builds, ...builds.toReversed()].map((build, i) => ({
    ...build, name:build.name + (i < builds.length ? "-forward" : "-reverse")
  }));
}

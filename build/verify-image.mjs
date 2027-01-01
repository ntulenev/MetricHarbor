// Compare the local release with its Linux image without starting the application.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync} from "node:fs";
import {join, resolve} from "node:path";
import {brotliDecompressSync, gunzipSync} from "node:zlib";
import {versionTag} from "../tests/version.mjs";

const docker = (...args) => execFileSync("docker", args, {encoding:"utf8", windowsHide:true}).trim();
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const publish = resolve("src/MetricHarbor/bin/Release/net10.0/publish/wwwroot");
const image = "metricharbor:" + versionTag.slice(1);
const scratch = resolve("src/Host.Tests/bin/TestRuns");
const files = root => readdirSync(root, {recursive:true, withFileTypes:true})
  .filter(entry => !entry.isDirectory()).map(entry => {
    assert.ok(entry.isFile(), "Unexpected entry in portal assets");
    return join(entry.parentPath, entry.name).slice(root.length + 1);
  }).sort();

function verify(root, names) {
  const read = name => readFileSync(join(root, name));
  const hashes = {};
  for (const name of names) {
    const decompress = name.endsWith(".gz") ? gunzipSync : name.endsWith(".br") ? brotliDecompressSync : null;
    if (decompress) {
      const source = name.slice(0, -3);
      assert.equal(digest(decompress(read(name))), digest(read(source)), name);
    } else {
      hashes[name] = digest(read(name));
    }
  }
  for (const name of Object.keys(hashes).filter(n => /\.(js|html)$/.test(n))) {
    for (const [, target, id] of read(name).toString().matchAll(/([\w-]+\.(?:css|js))\?v=([a-f0-9]{64})/g))
      assert.equal(hashes[target], id, name + " references " + target);
  }
  return hashes;
}

const expected = files(publish);
assert.ok(expected.includes("app.js") && expected.includes("index.html"), "Publish the portal first");
mkdirSync(scratch, {recursive:true});
const temp = mkdtempSync(join(scratch, "image-"));
try {
  const root = join(temp, "wwwroot");
  const id = docker("create", "--network", "none", image);
  assert.match(id, /^[0-9a-f]{64}$/);
  try {
    docker("cp", id + ":/app/wwwroot", root);
  } finally {
    docker("rm", id);
  }
  assert.deepEqual(files(root), expected, "Image and publish have different file lists");
  assert.deepEqual(verify(root, expected), verify(publish, expected), "Portal asset hashes differ");
  console.log("Verified", expected.length, "portal files in", image);
} finally {
  rmSync(temp, {recursive:true, force:true});
}

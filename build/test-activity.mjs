import {mkdirSync, rmSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";

// Keep cleanup out of this checkout until all work in the test process has stopped.
let registered = false;
export function protectTestRun() {
  if (registered) return;
  const root = resolve("src/Host.Tests/bin/TestRuns");
  mkdirSync(root, {recursive:true});
  const marker = resolve(root, ".active-" + process.pid + ".lock");
  writeFileSync(marker, "", {flag:"a"});
  process.once("exit", () => rmSync(marker, {force:true}));
  registered = true;
}

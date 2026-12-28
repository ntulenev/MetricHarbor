import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const outdir = "src/MetricHarbor/obj/browser";
await mkdir(outdir, { recursive: true });
await build({
  entryPoints: ["client/app.js"],
  outdir,
  bundle: true,
  format: "esm",
  minify: true,
  legalComments: "inline",
});
let html=await readFile("client/index.html","utf8");
for(const asset of ["app.js","app.css"]){
  const hash=createHash("sha256").update(await readFile(outdir+"/"+asset)).digest("hex");
  html=html.replaceAll("/"+asset,'/'+asset+'?v='+hash);
}
await writeFile(outdir+"/index.html",html);

import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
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
await copyFile("client/index.html", outdir + "/index.html");

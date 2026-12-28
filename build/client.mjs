import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const outdir = "src/MetricHarbor/obj/browser";
await mkdir(outdir, { recursive: true });
const engine="chart-engine.js";
await build({
  entryPoints:["client/"+engine],outdir,bundle:true,format:"esm",minify:true,legalComments:"inline"
});
const digest=createHash("sha256").update(await readFile(outdir+"/"+engine)).digest("hex");
await build({
  entryPoints: ["client/app.js"],
  plugins:[{
    name:"defer-chart-engine",
    setup(builder){
      builder.onResolve({filter:/^\.\/chart-engine\.js$/},()=>({
        external:true,path:"./"+engine+"?v="+digest
      }));
    }
  }],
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

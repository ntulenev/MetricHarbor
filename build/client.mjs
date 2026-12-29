import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const outdir = "src/MetricHarbor/obj/browser";
await mkdir(outdir, { recursive: true });

const assets=new Map();
async function fingerprint(file){
  const bytes=await readFile(outdir+"/"+file);
  assets.set(file,file+"?v="+createHash("sha256").update(bytes).digest("hex"));
}

// Build dependencies first. The portal and deferred tools share one UI module and project time zone.
for(const entry of ["ui.js","workspace.js","chart-engine.js","designer-grid.js","app.js"]){
  await build({
    entryPoints:["client/"+entry],outdir,bundle:true,format:"esm",minify:true,legalComments:"inline",
    plugins:[{
      name:"published-modules",
      setup(builder){
        builder.onResolve({filter:/^\.\//},args=>{
          const name=assets.get(args.path.slice(2));
          if(name)return {external:true,path:"./"+name};
        });
      }
    }]
  });
  await fingerprint(entry);
}
await fingerprint("app.css");
let html=await readFile("client/index.html","utf8");
for(const [file,url] of assets)html=html.replaceAll("/"+file,"/"+url);
await writeFile(outdir+"/index.html",html);

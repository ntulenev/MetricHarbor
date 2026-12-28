import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";

const digest=bytes=>createHash("sha256").update(bytes).digest("hex");

// Use relative paths and deterministic ordering so two independently staged copies can be compared.
export function publishManifest(root){
  const files=[];
  function collect(relative){
    for(const entry of readdirSync(join(root,relative),{withFileTypes:true})){
      const path=relative?relative+"/"+entry.name:entry.name;
      if(entry.isDirectory())collect(path);
      else if(entry.isFile()){
        const bytes=readFileSync(join(root,path));
        files.push({path,bytes:bytes.length,sha256:digest(bytes)});
      }else throw Error("Unexpected entry in published output: "+path);
    }
  }
  collect("");
  files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  if(!files.length)throw Error("No published files");
  return {sha256:digest(JSON.stringify(files)),files};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(publishManifest(process.argv[2])));

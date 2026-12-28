import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";

const digest=bytes=>createHash("sha256").update(bytes).digest("hex");

// Keep the raw manifest as the identity of the deployed bytes. For repeated builds in
// the same checkout only, ignore the SDK's generated HTTP modification times.
function comparable(bytes){
  const manifest=JSON.parse(bytes.toString("utf8"));
  for(const endpoint of manifest.Endpoints){
    for(const header of endpoint.ResponseHeaders??[]){
      if(header.Name==="Last-Modified"&&new Date(header.Value).toUTCString()===header.Value)
        header.Value="<generated>";
    }
  }
  return digest(JSON.stringify(manifest));
}

// Use relative paths and deterministic ordering so two independently staged copies can be compared.
export function publishManifest(root){
  const files=[];
  let endpointHash;
  function collect(relative){
    for(const entry of readdirSync(join(root,relative),{withFileTypes:true})){
      const path=relative?relative+"/"+entry.name:entry.name;
      if(entry.isDirectory())collect(path);
      else if(entry.isFile()){
        const bytes=readFileSync(join(root,path));
        if(path==="MetricHarbor.staticwebassets.endpoints.json")endpointHash=comparable(bytes);
        files.push({path,bytes:bytes.length,sha256:digest(bytes)});
      }else throw Error("Unexpected entry in published output: "+path);
    }
  }
  collect("");
  files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  if(!files.length)throw Error("No published files");
  const comparison=files.map(file=>file.path==="MetricHarbor.staticwebassets.endpoints.json"
    ?{path:file.path,sha256:endpointHash}:file);
  return {sha256:digest(JSON.stringify(files)),comparisonSha256:digest(JSON.stringify(comparison)),files};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(publishManifest(process.argv[2])));

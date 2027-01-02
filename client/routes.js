/** @import {Item} from "./ui.js" */
const reserved=new Set(["admin","projects","api","public","mcp","login","logout","signin-oidc","health","version","openapi"]);
const tools=new Set(["overview","design","metrics","datasets","deliveries","health","members","settings","integrations","backups","audit"]);
/** @param {string} slug @param {string} [path] */
export function projectPath(slug,path=""){
  const root=(reserved.has(slug)?"/projects/":"/")+slug;
  return !path||path==="overview"?root:root+"/"+path;
}

/** Disambiguate only names in the caller's current directory. Keep route IDs unchanged.
 * @param {import("./ui.js").Item[]} projects */
export function projectLabels(projects){
  const names=new Set(),duplicates=new Set();
  for(const p of projects){
    const key=p.name.trim().toLowerCase();
    if(names.has(key))duplicates.add(key);
    names.add(key);
  }
  return projects.map(p=>duplicates.has(p.name.trim().toLowerCase())?
    {...p,name:p.name+" · "+projectPath(p.slug)}:p);
}

/** @param {string} value */
function normalize(value){
  return value.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g,"-")
    .replace(/^-+|-+$/g,"");
}

/** Derive links from the published names, independent of favorites and sort order.
 * @param {Item[]} entries @param {string} [project] @returns {Map<string,string>} */
export function routeNames(entries,project){
  const prefix=project?normalize(project)+"-":"";
  const stems=entries.map(({name})=>{
    const stem=normalize(name);
    const short=prefix&&stem.startsWith(prefix)?stem.slice(prefix.length):stem;
    return short||(project?"dashboard":"page");
  });
  const distinct=new Set(),duplicates=new Set();
  for(const name of stems){
    if(distinct.has(name))duplicates.add(name);
    distinct.add(name);
  }
  return new Map(entries.map(({id},i)=>{
    const stem=stems[i];
    if(!duplicates.has(stem)&&!(project&&tools.has(stem)))return [id,stem];
    // Tilde is never produced by normalization. Extend the suffix for matching prefixes.
    let length=8;
    while(length<id.length&&entries.some(e=>e.id!==id&&e.id.startsWith(id.slice(0,length))))length++;
    return [id,stem+"~"+id.slice(0,length)];
  }));
}

/** @param {Map<string,string>} names @param {string} key */
export function resolveName(names,key){
  for(const [id,slug] of names)if(slug===key)return id;
  return "";
}

/** @param {string} path @param {string} hash @param {boolean} external */
export function parseRoute(path,hash,external){
  if(!external&&hash.startsWith("#view="))hash="";
  if(external||hash){
    const [pid="",page="overview",id="",sub="",extra]=hash.slice(1).split("/");
    if(extra!==undefined||(!/^[a-f0-9-]{36}$/i.test(pid)&&pid!=="admin"&&pid!=="")||
      !tools.has(page)||![id,sub].every(x=>/^[a-zA-Z0-9_-]*$/.test(x)))return null;
    return {pid,slug:"",page,id,sub,alias:""};
  }
  if(path==="/"||path==="/admin")return {pid:path.slice(1),slug:"",page:"overview",id:"",sub:"",alias:""};
  const parts=path.slice(1).replace(/\/$/,"").split("/");
  if(parts[0]==="projects")parts.shift();
  const [slug,section="",value="",part="",extra]=parts;
  if(!slug||!/^[a-z][a-z0-9_-]{0,63}$/.test(slug)||extra!==undefined||
    !parts.every(x=>/^[a-zA-Z0-9_~-]+$/.test(x)))return null;
  if(tools.has(section))return {pid:"",slug,page:section,id:value,sub:part,alias:""};
  if(part)return null;
  return {pid:"",slug,page:"overview",id:"",sub:value,alias:section};
}

/** @param {Item} project @param {string} id @param {string|undefined} alias @param {string} [sub] */
export function publicationPath(project,id,alias,sub=""){
  const root=alias?projectPath(project.slug,alias):"#"+project.id+"/overview/"+id;
  return root+(sub?"/"+sub:"");
}

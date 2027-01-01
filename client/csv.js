import {measurement} from "./measurement.js";
/** @import {Item} from "./ui.js" */
/** @template T @param {Generator<number,T>} task */
function finishNow(task){
  let step=task.next();
  while(!step.done)step=task.next();
  return step.value;
}

/** @template T @param {Generator<number,T>} task @param {AbortSignal} signal
 * @param {(position:number)=>void} progress */
async function runSlices(task,signal,progress){
  const sliceMs=8;
  while(!signal.aborted){
    const until=performance.now()+sliceMs;
    let step;
    do{
      step=task.next();
      if(step.done)return step.value;
    }while(performance.now()<until);
    progress(step.value);
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  return null;
}

/** @param {string} text @param {string} delimiter @param {number} [remaining] */
export function parseCsv(text,delimiter,remaining=Infinity){
  return finishNow(parseSteps(text,delimiter,remaining));
}

/** @param {string} text @param {string} delimiter @param {number} remaining @param {AbortSignal} signal
 * @param {(position:number)=>void} progress */
export function parseCsvAsync(text,delimiter,remaining,signal,progress){
  return runSlices(parseSteps(text,delimiter,remaining),signal,progress);
}

/** @param {string} text @param {string} delimiter @param {number} remaining */
function* parseSteps(text,delimiter,remaining){
  if(![",",";","\t"].includes(delimiter))throw Error("Choose a supported delimiter.");
  text=text.replace(/^\uFEFF/,"");
  /** @type {string[][]} */
  const rows=[];
  const lines=[1];
  let line=1;
  /** @type {string[]} */
  let row=[];
  let start=0,quoted=false,closed=false,escaped=false;
  // Retain a slice of each field instead of a chain of intermediate strings per character.
  /** @param {number} end */
  function field(end){
    const value=text.slice(start,closed?end-1:end);
    row.push(escaped?value.replaceAll('""','"'):value);
    closed=false;
    escaped=false;
  }
  function finish(){
    if(rows.length>remaining)throw Error("The combined file limit is 600,000 rows.");
    rows.push(row);
    row=[];
  }
  const checkEvery=32768;
  let checkpoint=checkEvery;
  for(let i=0;i<text.length;i++){
    if(i>=checkpoint){checkpoint+=checkEvery;yield i;}
    const c=text[i];
    if(c==="\n"||c==="\r"&&text[i+1]!=="\n")line++;
    if(quoted){
      if(c!=='"')continue;
      if(text[i+1]==='"'){escaped=true;i++;}
      else {quoted=false;closed=true;}
    }else if(c===delimiter||c==="\n"||c==="\r"){
      field(i);
      if(c!==delimiter){
        if(c==="\r"&&text[i+1]==="\n"){i++;line++;}
        lines.push(line);
        finish();
      }
      start=i+1;
    }else if(c==='"'&&i===start&&!closed){
      quoted=true;
      start++;
    }else if(c==='"'||closed)throw Error("Unexpected quote in row "+(rows.length+1));
  }
  if(quoted)throw Error("Missing closing quote.");
  if(row.length||start<text.length||closed){field(text.length);finish();}
  const headers=rows.shift()||[];
  if(!headers.length||headers.some(h=>!h.trim())||new Set(headers).size!==headers.length)
    throw Error("Provide a distinct non-empty heading for each column.");
  if(!rows.length)throw Error("No records to load.");
  return {headers,rows,lines:lines.slice(1,rows.length+1)};
}

/** @param {string} text @param {string} format */
export function instant(text,format){
  if(format==="date")text+="T00:00:00Z";
  const match=/^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.(\d{1,6}))?(?:Z|[+-]\d\d:\d\d)$/.exec(text);
  if(!match||!Number.isFinite(Date.parse(text))||new Date(match[1]).toISOString().slice(0,10)!==match[1])
    throw Error("Use a valid instant and an explicit offset.");
  const extra=(match[2]||"").slice(3).padEnd(3,"0");
  const iso=new Date(text).toISOString();
  return extra==="000"?iso:iso.replace("Z",extra+"Z");
}

/** @param {string} text @param {string} type @param {string} decimal */
function cell(text,type,decimal){
  if(type==="number"){
    const raw=decimal===","?text.replace(",","."):text;
    if(decimal===","&&text.includes(".")||! /^-?\d+(\.\d+)?$/.test(raw))
      throw Error("Use a decimal number with the selected separator.");
    return measurement(raw);
  }
  if(type==="boolean"){
    if(!["true","false"].includes(text))throw Error("Use true or false.");
    return text==="true";
  }
  return text;
}

/** @param {{headers:string[],rows:string[][],lines?:(string|number)[]}} file @param {Item} schema @param {Item} options */
export function mapDelivery(file,schema,options){
  return finishNow(mappingSteps(file,schema,options));
}

/** @param {Parameters<typeof mapDelivery>[0]} file @param {Item} schema @param {Item} options
 * @param {AbortSignal} signal @param {(position:number)=>void} progress */
export function mapDeliveryAsync(file,schema,options,signal,progress){
  return runSlices(mappingSteps(file,schema,options),signal,progress);
}

/**
 * Validate keys across the entire file once. Retain source positions so a preview or
 * retry only materializes the batch currently being sent to the server.
 * @param {Parameters<typeof mapDelivery>[0]} file @param {Item} schema @param {Item} options
 * @param {AbortSignal} signal @param {(position:number)=>void} progress
 */
export async function planDelivery(file,schema,options,signal,progress){
  const positions=new Uint32Array(file.rows.length);
  const checked=await runSlices(mappingSteps(file,schema,options,positions),signal,progress);
  if(!checked)return null;
  const count=checked.count;
  return {
    count,errors:checked.errors,
    /** @param {number} at */
    line(at){return file.lines?.[positions[at]]??positions[at]+2;},
    /** @param {number} start @param {number} length */
    batch(start,length){
      const rows=Array.from(positions.subarray(start,Math.min(count,start+length)),i=>file.rows[i]);
      const result=mapDelivery({headers:file.headers,rows},schema,options);
      if(result.errors.length)throw Error("Source changed. Validate again.");
      return result.rows;
    }
  };
}

/** @param {{headers:string[],rows:string[][],lines?:(string|number)[]}} file @param {Item} schema
 * @param {Item} options @param {Uint32Array} [positions] */
function* mappingSteps(file,schema,options,positions){
  const indices=[options.time,...schema.fields.map((/** @type {Item} */ f)=>options["col-"+f.id])];
  const mapped=indices.filter(s=>s!==""&&s!==undefined);
  if(new Set(mapped).size!==mapped.length)throw Error("Map each column only once.");
  if(options.time==="")throw Error("Choose the observation timestamp column.");
  const seen=new Set(),rows=[],errors=[],lines=[];
  let count=0;
  const checkEvery=256;
  for(const [index,values] of file.rows.entries()){
    if(index&&index%checkEvery===0)yield index;
    const line=file.lines?.[index]??index+2;
    let field="observedAt";
    try{
      if(file.headers.length!==values.length)throw Error("Column count differs from the headings.");
      const observedAt=instant(values[+options.time],options.format);
      /** @type {Item} */
      const row={observedAt};
      const identity=[observedAt];
      for(const f of schema.fields){
        field=f.key;
        const pos=options["col-"+f.id];
        const value=pos===""||pos===undefined?undefined:values[+pos];
        const blankTyped=options.blankTyped==="missing"&&f.type!=="text"&&!f.required&&!f.keyPart&&value==="";
        if(value===undefined||value===options.nullText||blankTyped){
          if(f.required||f.keyPart)throw Error("Value required.");
          continue;
        }
        row[field]=cell(value,f.type,options.decimal);
        if(f.keyPart)identity.push(row[field]);
      }
      const key=JSON.stringify(identity);
      if(seen.has(key))throw Error("Duplicate source key.");
      seen.add(key);
      if(positions)positions[count]=index;
      else {rows.push(row);lines.push(line);}
      count++;
    }catch(e){errors.push({row:line,field,error:e instanceof Error?e.message:"Invalid value."});}
  }
  return {rows,errors,lines,count};
}

/** @param {string} text */
export async function identity(text){
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  const hex=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join("-");
}

/** @param {unknown[][]} records */
export function csvText(records){
  return records.map(row=>row.map(cell=>{
    let text=String(cell??"");
    if(typeof cell==="string"&&!/^-\d+(?:\.\d+)?$/.test(text)&&/^[\s\u0000-\u001f]*[=+@-]/.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  }).join(",")).join("\r\n");
}

/** @param {string} filename @param {unknown[][]} rows */
export function download(filename,rows){
  const link=document.createElement("a");
  link.download=filename;
  link.href=URL.createObjectURL(new Blob([csvText(rows)],{type:"text/csv;charset=utf-8"}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

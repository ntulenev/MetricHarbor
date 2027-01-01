import {instant,parseCsv} from "./csv.js";
import {measurement} from "./measurement.js";
/** @import {Item} from "./ui.js" */

const sampleBytes=128*1024;
const sampleRows=100;
const maxFields=64;
const maxCode=64;

/** Read complete records only, including embedded newlines inside quoted fields.
 * @param {Blob} file @param {string} delimiter */
export async function csvSample(file,delimiter){
  const truncated=file.size>sampleBytes;
  const bytes=await file.slice(0,sampleBytes).arrayBuffer();
  const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes,{stream:truncated});
  let quoted=false,lines=0,end=0;
  for(let i=0;i<text.length;i++){
    if(text[i]==='"')quoted=!quoted;
    if(!quoted && (text[i]==="\n" || text[i]==="\r"&&text[i+1]!=="\n")){
      end=i+1;
      if(++lines>sampleRows)break;
    }
  }
  if(truncated && !end)throw Error("The sample needs a complete header and row within 128 KiB.");
  const sample=parseCsv(truncated||lines>sampleRows ? text.slice(0,end) : text,delimiter);
  if(sample.headers.length<2 || sample.headers.length>maxFields+1)
    throw Error("Choose a delimiter that gives one timestamp and 1–64 fields.");
  const bad=sample.rows.findIndex(row=>row.length!==sample.headers.length);
  if(bad>=0)throw Error("Check the column count on line "+sample.lines[bad]+".");
  return sample;
}

/** @param {string} text */
function timestampFormat(text){
  const mode=/^\d{4}-\d\d-\d\d$/.test(text) ? "date" : "iso";
  try{instant(text,mode);return mode;}catch{return "";}
}

/** @param {string} value */
function numeric(value){
  if(!/^-?(0|[1-9]\d*)(\.\d+)?$/.test(value))return false;
  try{measurement(value);return true;}catch{return false;}
}

/** @param {string[]} labels */
function codes(labels){
  const used=new Set();
  return labels.map(label=>{
    let base=label.trim().toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
    if(!base)base="field";
    if(!/^[a-z]/.test(base))base="field_"+base;
    let key=base.slice(0,maxCode);
    for(let i=2;used.has(key);i++){
      const suffix="_"+i;
      key=base.slice(0,maxCode-suffix.length)+suffix;
    }
    used.add(key);
    return key;
  });
}

/** @param {{headers:string[],rows:string[][]}} sample @param {number} [selected] */
export function suggestSchema({headers,rows},selected){
  const keys=codes(headers);
  const columns=headers.map((name,index)=>{
    const data=rows.map(row=>row[index]);
    const values=data.filter(v=>v!==""&&v!=="NULL");
    const required=values.length===data.length;
    const format=values.length ? timestampFormat(values[0]) : "";
    const consistent=format && values.every(value=>timestampFormat(value)===format);
    const identifier=/(^|_)(id|code|zip|sku|postal_code)$/.test(keys[index]);
    const type=identifier||!values.length ? "text" :
      values.every(numeric) ? "number" : values.every(value=>/^(true|false)$/.test(value)) ? "boolean" :
      consistent&&format==="date" ? "date" : "text";
    return {index,name,key:keys[index],type,required,format:consistent&&required?format:"",keyPart:false};
  });
  const choices=columns.filter(field=>field.format);
  const time=selected===undefined ? choices.length===1 ? choices[0] : undefined :
    choices.find(field=>field.index===selected);
  const fields=columns.filter(field=>field!==time);
  if(!time)return {choices,fields,time,duplicate:false};
  const stamps=rows.map(row=>instant(row[time.index],time.format));
  let distinct=new Set(stamps).size;
  const parts=[stamps];
  for(const field of fields){
    if(distinct===rows.length)break;
    if(!field.required||field.type!=="text"||field.format)continue;
    const values=rows.map(row=>row[field.index]);
    const size=new Set(rows.map((_,i)=>JSON.stringify([...parts.map(column=>column[i]),values[i]]))).size;
    if(size>distinct){
      field.keyPart=true;
      parts.push(values);
      distinct=size;
    }
  }
  return {choices,fields,time,duplicate:distinct<rows.length};
}

/** Rebuild the proposed mapping without retaining the file or a timestamp preference.
 * With several date columns, only infer time if every other heading matches the approved schema.
 * @param {{headers:string[],rows:string[][]}} file @param {Item[]} fields */
export function deliveryHints(file,fields){
  if(file.headers.length>maxFields+1)return;
  const rows=file.rows.slice(0,sampleRows);
  if(rows.some(row=>row.length!==file.headers.length))return;
  const sample=suggestSchema({headers:file.headers,rows});
  const approved=new Map(fields.map(f=>[f.key,f]));
  const remaining=sample.fields.filter(f=>approved.get(f.key)?.name!==f.name.trim());
  const time=sample.time??(remaining.length===1 && fields.length===file.headers.length-1
    ? sample.choices.find(c=>c.index===remaining[0].index) : undefined);
  const columns=new Map();
  let blankTyped=false;
  for(const candidate of sample.fields){
    const field=approved.get(candidate.key);
    if(!field||field.name!==candidate.name.trim()||candidate.index===time?.index)continue;
    columns.set(field.key,String(candidate.index));
    if(!field.required&&field.type!=="text"&&rows.some(row=>row[candidate.index]===""))blankTyped=true;
  }
  return {time,columns,blankTyped};
}

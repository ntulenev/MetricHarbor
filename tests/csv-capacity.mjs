// Opt-in boundary test for client parsing and mapping. Times are cumulative milliseconds.
import {parseCsv,mapDelivery} from "../client/csv.js";
import assert from "node:assert/strict";
const schema={fields:[
  {id:"a",key:"store",keyPart:true,type:"text",required:true},
  {id:"b",key:"amount",type:"number",required:true},
  {id:"c",key:"region",type:"text"}
]};
const mapping={time:"0","col-a":"1","col-b":"2","col-c":"3",decimal:",",format:"iso",nullText:"NULL"};
const header="instant;store;amount;region\r\n";
const started=performance.now(), parts=[];
const meter=(step)=>console.log(step,Math.round(performance.now()-started),Math.round(process.memoryUsage().heapUsed/1048576),Math.round(process.resourceUsage().maxRSS/1024));
let bytes=0;
for(let n=0;n<6;n++){
  const unit=i=>"2028-02-29T00:00:00."+String(i).padStart(6,"0")+"Z;00"+n+";1,25;";
  const size=16*1024*1024;
  const filler=size-header.length-100000*(unit(0).length+2);
  const a="b".repeat(Math.floor(filler/100000));
  const rows=Array.from({length:100000},(_,i)=>unit(i)+a+(i<filler%100000?"b":"")+"\r\n");
  const file=header+rows.join("");
  assert.equal(Buffer.byteLength(file),size);
  bytes+=file.length;
  const part=parseCsv(file,";",600000-n*100000);
  assert.equal(part.rows.length,100000);
  parts.push({...part,lines:part.lines.map(i=>"part-"+n+" - "+i)});
  meter("parsed "+n);
}
const result=mapDelivery({headers:parts[0].headers,rows:parts.flatMap(p=>p.rows),lines:parts.flatMap(p=>p.lines)},schema,mapping);
meter("mapped");
assert.equal(result.errors.length,0);
assert.equal(result.rows.length,600000);
assert.equal(result.rows.at(-1).observedAt,"2028-02-29T00:00:00.099999Z");
assert.equal(result.rows.reduce((sum,row)=>sum+row.amount,0),750000);
console.log("Passed",bytes,result.rows.length,result.lines.at(-1));

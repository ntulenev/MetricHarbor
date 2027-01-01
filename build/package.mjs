// Each binary frame authenticates the package ID, sequence number and final-frame bit.
// Reader and writer keep a bounded working set, including when a package is malformed.
import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { open } from "node:fs/promises";
import { StringDecoder } from "node:string_decoder";
import assert from "node:assert/strict";

// Version two requires reconciliation of missing and empty field values.
// The authenticated envelope remains readable for older snapshots throughout 2.x.
const contract={decimals:"canonical-text",time:"UTC",nulls:"distinct-from-empty",coverage:"per-field"};
const MAX_LINE = 4 * 1024 * 1024;
const TARGET = 512 * 1024;
const HEADER = 33;
const ALG = "aes-256-gcm";
const aad = (id,index,last)=>Buffer.from("MetricHarbor/1/"+id+"/"+index+"/"+last);
const types = new Set(["project","datasets","dataset_schemas","schema_fields","metrics","metric_versions",
  "dashboards","dashboard_revisions","widget_metrics","import_batches","observations","reference","sum","buckets"]);
function inventory(line,counts) {
  const {type,value}=JSON.parse(line);
  assert.ok(types.has(type) && value && typeof value==="object");
  counts[type]=(counts[type]||0)+1;
  return type==="project"?value:null;
}

export async function seal(stream,file,id,key,quota,tick,measurement) {
  const handle=await open(file,"wx",0o600);
  let frame=0, size=0, source, buffer=[], length=0;
  const counts={}, hash=createHash("sha256");
  async function write(body,last) {
    const began=measurement && performance.now();
    const header=Buffer.alloc(HEADER);
    const iv=randomBytes(12);
    header.writeUInt32BE(body.length);
    header[4]=last;
    iv.copy(header,5);
    const cipher=createCipheriv(ALG,key,iv);
    cipher.setAAD(aad(id,frame++,last));
    const data=Buffer.concat([cipher.update(body),cipher.final()]);
    cipher.getAuthTag().copy(header,17);
    size+=HEADER+body.length;
    assert.ok(size<=quota,"Package quota exceeded");
    const packet=Buffer.concat([header,data]);
    const spooling=measurement && performance.now();
    await handle.writeFile(packet);
    if(measurement){
      measurement.frameMs+=spooling-began;
      measurement.spoolMs+=performance.now()-spooling;
    }
    await tick();
  }
  async function flush(){
    if(!length)return;
    const body=Buffer.from(buffer.join("\n")+"\n");
    hash.update(body);
    await write(body,0);
    buffer=[]; length=0;
  }
  async function* records(){
    const decoder=new StringDecoder("utf8");
    let tail="";
    for await(const chunk of stream){
      const text=tail+decoder.write(typeof chunk==="string"?Buffer.from(chunk):chunk);
      const lines=text.split(/\r\n?|\n/);
      tail=lines.pop();
      assert.ok(tail.length<MAX_LINE,"Oversized backup record");
      yield lines;
    }
    yield [tail+decoder.end()];
  }
  try{
    if(measurement)Object.assign(measurement,{frameMs:0,spoolMs:0});
    // Process a read at a time. Only encode a frame once, after validating every record.
    for await(const lines of records()){
      for(const line of lines){
        if(!line)continue;
        const bytes=Buffer.byteLength(line)+1;
        assert.ok(bytes<=MAX_LINE,"Oversized backup record");
        const doc=inventory(line,counts);
        if(doc)source=doc;
        if(length+bytes>TARGET)await flush();
        buffer.push(line);
        length+=bytes;
      }
    }
    await flush();
    assert.equal(counts.project,1);
    assert.equal(source.format,2);
    assert.ok(source.schema>=14);
    assert.equal(counts.buckets||0,source.full?(counts.datasets||0):0);
    const manifest={format:2,contract,...(source.scope?{scope:source.scope}:{}),sources:source.sources??null,id,counts,sha256:hash.digest("hex"),frames:frame,cutoff:source.cutoff,
      schema:source.schema,release:source.release,source:source.source,full:source.full};
    await write(Buffer.from(JSON.stringify(manifest)),1);
    const sync=measurement && performance.now();
    await handle.sync();
    if(measurement)measurement.syncMs=performance.now()-sync;
    return {...manifest,bytes:size};
  }finally{await handle.close()}
}

export async function unseal(file,id,key,quota,consume) {
  const handle=await open(file,"r");
  const counts={}, hash=createHash("sha256");
  let offset=0,index=0,source;
  async function read(length) {
    const buf=Buffer.alloc(length);
    let at=0;
    while(at<length){
      const {bytesRead}=await handle.read(buf,at,length-at,offset);
      assert.ok(bytesRead>0,"Incomplete backup");
      at+=bytesRead;
      offset+=bytesRead;
    }
    return buf;
  }
  try{
    const {size}=await handle.stat();
    assert.ok(size<=quota,"Package quota exceeded");
    for(;;){
      const header=await read(HEADER), length=header.readUInt32BE(), last=header[4];
      assert.ok(length>0&&length<=MAX_LINE&&last<=1);
      const decipher=createDecipheriv(ALG,key,header.subarray(5,17));
      decipher.setAAD(aad(id,index,last));
      decipher.setAuthTag(header.subarray(17));
      const body=Buffer.concat([decipher.update(await read(length)),decipher.final()]);
      if(last){
        const manifest=JSON.parse(body);
        assert.equal(offset,size);
        assert.equal(counts.project,1);
        assert.equal(manifest.id,id);
        assert.ok([1,2].includes(manifest.format),"Unsupported package format");
        assert.equal(manifest.release,source.release);
        if(manifest.format===2){
          assert.deepEqual(manifest.contract,contract);
          assert.deepEqual(manifest.scope,source.scope);
          assert.deepEqual(manifest.sources??null,source.sources??null);
          assert.equal(source.format,2);
          assert.ok(source.schema>=14);
          assert.equal(counts.buckets||0,source.full?(counts.datasets||0):0);
        }else{
          assert.equal(source.format,undefined);
          assert.equal(counts.buckets,undefined);
        }
        assert.equal(manifest.frames,index);
        assert.equal(manifest.sha256,hash.digest("hex"));
        assert.deepEqual(manifest.counts,counts);
        assert.equal(source.source,manifest.source);
        assert.equal(source.full,manifest.full);
        assert.equal(source.schema,manifest.schema);
        assert.equal(source.cutoff,manifest.cutoff);
        return {...manifest,bytes:size};
      }
      hash.update(body);
      const text=body.toString("utf8");
      assert.ok(text.endsWith("\n"));
      for(const line of text.slice(0,-1).split("\n")){
        const doc=inventory(line,counts);
        if(doc)source=doc;
      }
      await consume(body);
      index++;
    }
  }finally{await handle.close()}
}

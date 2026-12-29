import test from "node:test";
import assert from "node:assert/strict";
import {Readable} from "node:stream";
import {randomUUID} from "node:crypto";
import {mkdir,mkdtemp,rm,readFile,writeFile} from "node:fs/promises";
import {seal,unseal} from "../../build/package.mjs";

// Synthetic configuration emitted by the 1.4 writer using this test's constant key.
const legacy="AAAAewCFLj36ITbYs6mUXLAgQDGZnzocdFps2cSH95YqbxIsE2c0lAEiVBGHn+jSgPXgdcDUxLmknEz0wAXu19jOIymsL7j57hezTFYnrGT7Q83o7egHAk50cVWJjvPunbgSCC8BvR0/CFXd2DRO8haqXELMuFbr1NfbrI0TLUJ+zoJ1qYE+I+sWgNNGH8GQs2XdI84iqPG2n0DqAAAA5wHZVZWmxbexAUKA4XQthgVvv4ufNQxc3X3dshdY2g0XKUNA1Rp4KJEya5hsF/3bsGjv8q9r+XYbM4Ak0J08ceeeKePq4FmdQgFkRF9rYAI0omJ8RfmNKQq3/nkl2Xn1gOBZy+GBxtXDrh/M20Mel1QIgpMuM+8Bgza3fG099QdpXVI0+O9z6kti3cqF+U0ZMJLeuDykmZ3LB3WzvK+otEwH/YlwU57SebJzVWpAzeaYPkOBo+wNWesARX+D9ul9zSblFq5toLKRj1A/TtD92QfgeIeE/8iLevn/5Ykj7fDgl2y9kYqFWuxgHstMQ/Q0ect2WklpayfgphKLmIYnjfRFX1xC";
const key=Buffer.alloc(32,7),root="src/Host.Tests/bin/TestRuns/";
const noop=async()=>{};
test("framing preserves split UTF-8, mixed newlines and a final unterminated record",async t=>{
  await mkdir(root,{recursive:true});
  const dir=await mkdtemp(root+"frames-")+"/";
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const record=JSON.stringify({type:"project",value:{format:2,schema:20,full:false,
    source:"test",name:"Båt",cutoff:"2028-01-02T00:00:00Z",release:"test"}});
  const sample=JSON.stringify({type:"datasets",value:{name:"é".repeat(160000)}});
  const bytes=Buffer.from(record+"\r\n\n"+sample+"\r"+sample);
  const split=bytes.indexOf("å")+1;
  const chunks=[bytes.subarray(0,split),bytes.subarray(split,Buffer.byteLength(record)+1),
    bytes.subarray(Buffer.byteLength(record)+1)];
  const stats={};
  const report=await seal(Readable.from(chunks),dir+"split","test",key,1e6,noop,stats);
  const expected=await seal(Readable.from([[record,sample,sample].join("\n")+"\n"]),dir+"one","test",key,1e6,noop);
  assert.deepEqual(report,expected);
  assert.equal(report.frames,2);
  assert.equal(report.counts.datasets,2);
  assert.ok(stats.spoolMs>=0 && stats.syncMs>=0 && stats.frameMs>=0);
  assert.deepEqual(await unseal(dir+"split","test",key,1e6,noop),report);
  await assert.rejects(seal(Readable.from([record+"\n"+"é".repeat(2200000)]),dir+"huge","test",key,1e7,noop),/Oversized/);
  await assert.rejects(seal(Readable.from([record+"\n{}"]),dir+"bad","test",key,1e6,noop));
});
test("version one reader and mandatory version two package metadata",async t=>{
  await mkdir(root,{recursive:true});
  const dir=await mkdtemp(root+"contract-")+"/";
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const old=dir+randomUUID()+".v1";
  await writeFile(old,Buffer.from(legacy,"base64"));
  assert.equal((await unseal(old,"fixture",key,4096,noop)).format,1);
  const output=dir+randomUUID()+".v2";
  const doc={type:"project",value:{format:2,source:"sample",schema:14,full:false,
    release:"v2.0.0",cutoff:"2028-01-02T00:00:00Z"}};
  const items=()=>Readable.from([JSON.stringify(doc)+"\n"]);
  const report=await seal(items(),output,"sample",key,4096,noop);
  assert.equal(report.contract.nulls,"distinct-from-empty");
  assert.deepEqual(await unseal(output,"sample",key,4096,noop),report);
  await assert.rejects(unseal(output,"sample",key,64,noop));
  await assert.rejects(unseal(output,"different",key,4096,noop));
  const bytes=await readFile(output);
  bytes[bytes.length-1]^=1;
  await writeFile(output,bytes);
  await assert.rejects(unseal(output,"sample",key,4096,noop));
  doc.value.format=99;
  await assert.rejects(seal(items(),dir+randomUUID(), "sample",key,4096,noop));
});

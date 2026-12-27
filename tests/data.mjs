import assert from 'node:assert/strict';
import {isolated} from '../build/isolated.mjs';
import {randomUUID} from 'node:crypto';
await isolated(async({origin,token,restart})=>{
 const bearer=await token('owner');
 async function api(path,body,status=200,method=body?'POST':'GET',rev){
  const res=await fetch(origin+'/api/v1'+path,{method,headers:{authorization:'Bearer '+bearer,'content-type':'application/json',...(rev?{'if-match':String(rev)}:{})},body:JSON.stringify(body)});
  const data=await res.json().catch(()=>({}));assert.equal(res.status,status,path+' '+JSON.stringify(data));return data;
 }
 const admin=(await api('/me')).account.id;
 const project=await api('/projects',{admin,slug:'store',name:'Online Store'},201);
 const p='/projects/'+project.id;
 const dataset=await api(p+'/datasets',{name:'Orders',key:'orders',timeZone:'UTC',grain:'instant',fields:[
  {name:'Store',key:'store',type:'text',required:true,keyPart:true},{name:'Count',key:'count',type:'number',required:true,keyPart:false}]},201);
 const d=p+'/datasets/'+dataset.id;
 const rows=[{observedAt:'2028-02-29T08:00:00Z',store:'north',count:12},{observedAt:'2028-02-29T18:00:00Z',store:'north',count:8}];
 const batch={batchId:randomUUID(),schemaVersion:1,mode:'upsert',rows};
 const send=(b,status=200)=>api(d+'/imports',b,status);
 await api(d+'/imports/validate',batch);
 assert.equal((await api(d+'/rows')).length,0);
 const receipt=await send(batch);
 assert.equal(receipt.inserted,2);
 assert.deepEqual(await send(batch),receipt);
 await send({...batch,mode:'append'},409);
 await send({...batch,mode:'append',batchId:randomUUID()},409);
 const bad=await send({...batch,batchId:randomUUID(),rows:[{...rows[0],count:0},{...rows[1],count:'bad'}]},422);
 assert.deepEqual(bad.errors,[{row:2,field:'count'}]);
 const third={observedAt:'2028-02-29T19:00:00Z',store:'south',count:5};
 const row=await api(d+'/rows?schemaVersion=1',third,201);
 await api(d+'/rows/'+row.id+'?schemaVersion=1',{...third,store:'north'},422,'PATCH',1);
 await api(d+'/rows/'+row.id+'?schemaVersion=1',third,200,'PATCH',1);
 await api(d+'/rows/'+row.id,undefined,412,'DELETE',1);
 await api(d+'/rows/'+row.id,undefined,200,'DELETE',2);
 await send({...batch,batchId:randomUUID(),rows:[third]});
 await restart();
 const sum=async()=> (await api(d+'/rows')).reduce((n,r)=>n+Number(r.values.count.text),0);
 assert.equal(await sum(),25);
 // Before correction
 assert.equal((await send({...batch,batchId:randomUUID(),rows:[{...rows[1],count:10}]})).updated,1);
 assert.equal(await sum(),27);
 console.log('Replay, rollback, correction, CRUD and restart passed');
});

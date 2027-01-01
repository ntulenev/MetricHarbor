import test from "node:test";
import assert from "node:assert/strict";
import {csvSample,suggestSchema,deliveryHints} from "../../client/csv-sample.js";
import {mapDelivery,parseCsv} from "../../client/csv.js";

const inspect=text=>csvSample(new Blob([text]),",");

test("suggestions preserve identifiers and offer a discriminator for repeated instants",async()=>{
  const data=await inspect("date,Store ID,units,active,notes\n2028-02-29,001,12,true,NULL\n2028-02-29,002,8,false,ok");
  const plan=suggestSchema(data);
  assert.equal(plan.time.index,0);
  assert.equal(plan.duplicate,false);
  assert.deepEqual(plan.fields.map(f=>[f.key,f.type,f.required,f.keyPart]),[
    ["store_id","text",true,true],["units","number",true,false],
    ["active","boolean",true,false],["notes","text",false,false]]);
  assert.equal(suggestSchema(await inspect("time,route,qty\n2028-02-01,001,5")).fields[0].type,"text");
});

test("ambiguous times require a choice and invalid calendars or missing offsets have no suggestion",async()=>{
  const data=await inspect("start,end,id\n2028-02-01,2028-03-01,23");
  assert.equal(suggestSchema(data).time,undefined);
  assert.equal(suggestSchema(data,1).time.name,"end");
  assert.equal(suggestSchema(data,1).fields[0].type,"date");
  for(const date of ["01/02/2028","2028-02-31","2028-02-01T10:00:00","NULL"])
    assert.equal(suggestSchema(await inspect("date,qty\n"+date+",10")).choices.length,0);
  const same=await inspect("time,qty\n2028-01-01T00:00:00Z,1\n2028-01-01T01:00:00+01:00,2");
  assert.equal(suggestSchema(same).duplicate,true);
});

test("samples respect complete quoted records, field and byte limits and colliding codes",async()=>{
  const headings="time,A-B,A B,001";
  const first='2028-01-01,"two\nlines","a ""note""",123';
  const data=await inspect([headings,...Array(102).fill(first)].join("\r\n"));
  assert.equal(data.rows.length,100);
  assert.deepEqual(suggestSchema(data).fields.map(f=>f.key),["a_b","a_b_2","field_001"]);
  const partial=await inspect(headings+"\n"+first+'\n2028-01-02,"'+"x".repeat(150000));
  assert.equal(partial.rows.length,1);
  await assert.rejects(inspect("a,b\n1"),/line 2/);
  await assert.rejects(inspect("time,a,a\nx,1,2"),/distinct/);
  await assert.rejects(inspect("time;amount\n2028-01-01;1"),/delimiter/);
  await assert.rejects(inspect(Array.from({length:66},(_,i)=>"f"+i).join(",")+"\n1"),/64 fields/);
});

test("whole-file mapping still reports errors beyond the sample",async()=>{
  const text=["time,units",...Array.from({length:101},(_,i)=>
    new Date(Date.UTC(2028,0,i+1)).toISOString()+","+(i===100?"invalid":i))].join("\n");
  const proposed=suggestSchema(await inspect(text));
  assert.equal(proposed.fields[0].type,"number");
  const mapped=mapDelivery(parseCsv(text,","),{fields:[{...proposed.fields[0],id:"units"}]},
    {time:"0",format:"iso","col-units":"1",decimal:".",nullText:"NULL"});
  assert.equal(mapped.errors[0].row,102);
});

test("the approved schema disambiguates two date columns on reselect, even after reordering",async()=>{
  const file=await inspect("opened,closed,Units\n2028-02-28,2028-02-29,3");
  const fields=suggestSchema(file,1).fields;
  assert.equal(deliveryHints(file,fields).time.index,1);
  const reordered=await inspect("closed,Units,opened\n2028-02-29,3,2028-02-28");
  const hints=deliveryHints(reordered,fields);
  assert.equal(hints.time.index,0);
  assert.equal(hints.time.format,"date");
  assert.deepEqual([...hints.columns],[["units","1"],["opened","2"]]);
  assert.equal(deliveryHints(reordered,[{...fields[0],name:"Other"},fields[1]]).time,undefined);
  assert.equal(deliveryHints({...file,rows:[["incomplete"]]},fields),undefined);
});

test("optional typed blanks coexist with null markers and empty text stays distinct",async()=>{
  const file=await inspect("Day,Units,Flag,Comment\n2028-02-26,1,true,note\n2028-02-27,,,\n2028-02-28,NULL,false,NULL");
  const fields=suggestSchema(file,0).fields.map(f=>({...f,id:f.key}));
  const hints=deliveryHints(file,fields);
  assert.ok(hints.blankTyped);
  const mapping={time:"0",format:"date",nullText:"NULL",decimal:".",
    ...Object.fromEntries([...hints.columns].map(([key,index])=>["col-"+key,index]))};
  const mapped=mapDelivery(file,{fields},{...mapping,blankTyped:"missing"});
  assert.deepEqual(mapped.errors,[]);
  assert.equal(mapped.rows[1].units,undefined);
  assert.equal(mapped.rows[1].flag,undefined);
  assert.equal(mapped.rows[1].comment,"");
  assert.equal(mapped.rows[2].comment,undefined);
  assert.equal(mapped.rows[2].flag,false);
  assert.equal(mapDelivery(file,{fields},mapping).errors[0].row,3);
  const required=fields.map(f=>({...f,required:true}));
  assert.equal(mapDelivery(file,{fields:required},{...mapping,blankTyped:"missing"}).errors[0].row,3);
});

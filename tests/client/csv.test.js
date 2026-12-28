import test from "node:test";
import assert from "node:assert/strict";
import {parseCsv,mapDelivery,parseCsvAsync,mapDeliveryAsync,planDelivery,identity,csvText} from "../../client/csv.js";

test("CSV counts significant digits independently of trailing zeros and enforces scale",()=>{
  for(const decimal of [",","."]){
    const file=parseCsv(header+"2028-02-29T00:00:00Z;001;123456789012345"+decimal+"00;A\n"+
      "2028-02-29T01:00:00Z;002;0"+decimal+"0000000000001;B",";");
    const result=mapDelivery(file,schema,{...mapping,decimal});
    assert.equal(result.rows[0].amount,123456789012345);
    assert.deepEqual(result.errors.map(e=>e.row),[3]);
  }
});

const schema={fields:[
  {id:"a",key:"store",keyPart:true,type:"text",required:true},
  {id:"b",key:"amount",type:"number",required:true},
  {id:"c",key:"region",type:"text"}
]};
const mapping={time:"0","col-a":"1","col-b":"2","col-c":"3",decimal:",",format:"iso",nullText:"NULL"};
const header="instant;store;amount;region\r\n";
test("cooperative CSV work preserves source lines and duplicates and cancels before validation",async()=>{
  const controller=new AbortController();
  const rows=Array.from({length:30000},(_,i)=>'2028-02-29T00:00:00Z;'+i+';1,20;"a\nb"');
  const text=header+rows.join("\r\n")+"\r\n"+rows[0];
  const file=await parseCsvAsync(text,";",40000,controller.signal,()=>{});
  assert.deepEqual(file,parseCsv(text,";"));
  const result=await mapDeliveryAsync(file,schema,mapping,controller.signal,()=>{});
  assert.deepEqual(result,mapDelivery(file,schema,mapping));
  assert.equal(result.errors.at(-1).row,60002);
  const plan=await planDelivery(file,schema,mapping,controller.signal,()=>{});
  assert.equal(plan.count,30000);
  assert.equal(plan.rows,undefined);
  assert.deepEqual(plan.errors,result.errors);
  assert.equal(plan.line(12012),result.lines[12012]);
  assert.deepEqual(plan.batch(12012,1000),result.rows.slice(12012,13012));
  assert.deepEqual(plan.batch(29998,1000),result.rows.slice(29998));
  const stopped=await mapDeliveryAsync(file,schema,mapping,controller.signal,()=>controller.abort());
  assert.equal(stopped,null);
  assert.equal(await parseCsvAsync(text,";",40000,controller.signal,()=>{}),null);
});
test("file mapping preserves leading zeroes, quoted separators, null, empty and DST offsets",()=>{
  const text=header+'2028-10-29T02:30:00+02:00;001;-1,25;"Bay; B"\n'+
    '2028-10-29T02:30:00+01:00;001;2,25;NULL\n2028-10-29T03:30:00+01:00;002;1;';
  const {rows,errors}=mapDelivery(parseCsv(text,";"),schema,mapping);
  assert.deepEqual(errors,[]);
  assert.equal(rows[0].store,"001");
  assert.equal(rows[0].amount,-1.25);
  assert.equal(rows[0].region,"Bay; B");
  assert.notEqual(rows[1].observedAt,rows[0].observedAt);
  assert.equal(rows[1].region,undefined);
  assert.equal(rows[2].region,"");
});
test("reject ambiguous dates, duplicate keys and malformed headings before staging",async()=>{
  const row='2028-02-29T00:00:00Z;001;2,5;A\n';
  const file=parseCsv(header+row+row+row.replace("Z","")+row.replace("02-29","02-30"),";");
  assert.deepEqual(mapDelivery(file,schema,mapping).errors.map(e=>e.row),[3,4,5]);
  assert.throws(()=>parseCsv("a,a\n1,2",","));
  assert.throws(()=>parseCsv('a,b\n"oops',","));
  assert.equal(await identity(row),await identity(row));
  assert.equal(csvText([["=formula", " x", -2]]),'"\'=formula"," x","-2"');
});

test("signed decimals round trip while formulas remain text",()=>{
  const text=csvText([["-0.010","-1+2","001",'a"b',""]]);
  assert.match(text,/^"-0\.010","'-1\+2","001","a""b",""$/);
});

test("preserves physical line numbers and distinct microseconds across quoted fields",()=>{
  const text=header+'2028-02-29T00:00:00.123001Z;001;2;"a\nb"\r\n'+
    '2028-02-29T00:00:00.123002Z;001;2;b\nwrong;001;2;b';
  const data=mapDelivery(parseCsv(text,";"),schema,mapping);
  assert.deepEqual(data.lines,[2,4]);
  assert.equal(data.errors[0].row,5);
  assert.equal(data.rows[1].observedAt,"2028-02-29T00:00:00.123002Z");
});

test("slice quoted fields and stop as soon as the remaining multipart budget runs out",()=>{
  const text='a,b,c\r\n"","one""two","one\r\ntwo"\r\n,,""""';
  const file=parseCsv(text,",",2);
  assert.deepEqual(file.rows,[["",'one"two',"one\r\ntwo"],["","",'"']]);
  assert.deepEqual(file.lines,[2,4]);
  assert.throws(()=>parseCsv(text,",",1),/combined file limit/);
  assert.throws(()=>parseCsv("a\nb\n",",",0),/combined file limit/);
  assert.throws(()=>parseCsv('a\n"b"extra',","),/Unexpected quote/);
});

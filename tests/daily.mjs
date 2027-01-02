import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

export async function daily({send,sql,read,id,source}){
  await send("health",undefined,403,"reader");
  await send("access-review",undefined,403,"reader");
  const dashboard=sql("select id from dashboards where project_id='"+id+"'");
  const {items}=await send("history",{dashboard});
  assert.equal(items.length,3);
  assert.equal(items.at(-1).revision,3);
  assert.deepEqual((await send("history",{dashboard:randomUUID()})).items,[]);
  const report=await send("health");
  const owner=report.owners[0].id;
  const dataset=source.id;
  await send("expect",{dataset,owner:randomUUID(),hours:1},400);
  await send("expect",{dataset,hours:1},400);
  await send("expect",{dataset,hours:0});
  await send("expect",{dataset,owner,hours:1});
  sql("update datasets set last_imported_at=now()-interval '2 hours' where id='"+dataset+"'");
  assert.equal((await send("health")).datasets.find(d=>d.id===dataset).overdue,true);
  assert.equal(sql("select count(*) from missed_deliveries where project_id='"+id+"'"),"1");
  const expected={owner,hours:1};
  await send("expect",{dataset,owner:randomUUID(),hours:0,expected},400);
  await send("expect",{dataset,owner,hours:0},428);
  const pause={dataset,hours:0,expected},key=randomUUID();
  await send("expect",pause,200,"owner",key);
  await send("expect",pause,200,"owner",key);
  for(const hours of [0,24])await send("expect",{dataset,owner,hours,expected},412);
  await send("expect",{dataset,owner,hours:0,expected:{owner}},400);
  for(const settings of [{dataset,hours:0},{dataset,owner,hours:0}]){
    await send("expect",{...settings,expected:{owner,hours:0}});
    const paused=(await send("health")).datasets.find(d=>d.id===dataset);
    assert.equal(paused.owner_id,owner);
    assert.equal(paused.hours,null);
    assert.equal(paused.overdue,false);
  }
  await send("expect",{dataset,owner,hours:1,expected:{owner,hours:0}});
  await send("expect",pause,200,"owner",key);
  assert.equal((await send("health")).datasets.find(d=>d.id===dataset).overdue,true);
  const {rows,stamp}=await send("find-rows",{dataset,date:"2028-02-29",term:"north"});
  assert.equal(rows.length,2);
  const next=await send("find-rows",{dataset,date:"2028-02-29",term:"north",dimension:"store",cursor:rows[0].id});
  assert.deepEqual(next.rows,[rows[1]]);
  await send("find-rows",{dataset,cursor:randomUUID()},412);
  const changes=rows.map(r=>({id:r.id,revision:r.revision,value:String(+r.payload.count.Text+1)}));
  const correction={dataset,field:"count",reason:"Updated counts",stamp,changes};
  await send("correct",{...correction,changes:[changes[0],{...changes[1],revision:78}]},412);
  await read(25);
  await send("correct",{...correction,field:"region"},422);
  const receipt=await send("correct",correction);
  await read(27);
  await send("correct",correction,412);
  const undo={dataset,correction:receipt.id,reason:"Reconcile"};
  await send("undo",undo);
  await send("undo",undo,412);
  await read(25);
  const field=source.fields[0];
  const label={dataset,revision:source.revision,field:field.id,label:"Location"};
  await send("label-field",{...label,label:"Coastal weather "+"\u{1f30a}".repeat(75)},422);
  assert.equal(Number(sql("select revision from datasets where id='"+dataset+"'")),source.revision);
  const preflight=readFileSync("src/Persistence/Operations/check-field-labels.sql","utf8");
  assert.equal(sql(preflight),"");
  sql("update datasets set definition=jsonb_set(definition,'{Fields,0,Name}',to_jsonb(repeat(chr(127754),81))) where id='"+dataset+"'");
  assert.equal(sql(preflight),[id,dataset,source.revision,field.id].join("|"));
  await send("label-field",label);
  assert.equal(sql(preflight),"");
  await send("label-field",label,412);
  assert.equal(sql("select definition#>>'{Fields,0,Name}' from datasets where id='"+dataset+"'"),"Location");
  sql("insert into integration_grants(project_id,id,subject,profile,expires,author) select '"+id+
    "',gen_random_uuid(),'sample-'||i,'viewer',now()+interval '1 day','"+owner+"' from generate_series(1,2) i");
  // A newer optional measure can be added to a historical row and undone independently.
  sql(`update datasets set definition=definition || jsonb_build_object('Version',2,'Revision',3,
     'Fields',(definition->'Fields') || jsonb_build_array(jsonb_build_object(
        'Key',jsonb_build_object('Value','extra'),'Type','number','Name','Extra',
        'Id',jsonb_build_object('Value',gen_random_uuid()),'KeyPart',false,'Required',false,
        'Prepared',false,'Allowed','[]'::jsonb))),revision=3 where id='${dataset}';
    insert into dataset_schemas select project_id,id,2,definition from datasets where id='${dataset}';
    insert into schema_fields select project_id,id,2,(f#>>'{Id,Value}')::uuid,f#>>'{Key,Value}'
      from datasets cross join jsonb_array_elements(definition->'Fields') f where id='${dataset}'`);
  const page=await send("find-rows",{dataset,term:"north",dimension:"store",offset:1});
  const [record]=page.rows;
  const version=()=>sql("select schema_version,payload?'extra' from observations where id='"+record.id+"'");
  const updated=await send("correct",{dataset,field:"extra",stamp:page.stamp,reason:"Optional measure",
    changes:[{id:record.id,revision:record.revision,value:"-1.25"}]});
  assert.equal(version(),"2|t");
  await send("undo",{dataset,correction:updated.id,reason:"Restore previous schema"});
  assert.equal(version(),"1|f");
  const {grants}=await send("access-review");
  await send("revoke-selected",{grants:[grants[0],{id:randomUUID(),revision:1}]},412);
  assert.equal((await send("access-review")).grants.some(g=>g.revoked),false);
  assert.equal((await send("revoke-selected",{grants})).revoked,2);
  assert.ok((await send("access-review")).grants.every(g=>g.revoked));
  console.log("Missed delivery, atomic correction 25 → 27 → 25, stable field IDs and bulk revocation passed");
}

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
  await send("expect",{dataset,owner,hours:1});
  sql("update datasets set last_imported_at=now()-interval '2 hours' where id='"+dataset+"'");
  assert.equal((await send("health")).datasets.find(d=>d.id===dataset).overdue,true);
  assert.equal(sql("select count(*) from missed_deliveries where project_id='"+id+"'"),"1");
  const {rows,stamp}=await send("find-rows",{dataset,date:"2028-02-29",term:"north"});
  assert.equal(rows.length,2);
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
  await send("label-field",label);
  await send("label-field",label,412);
  assert.equal(sql("select definition#>>'{Fields,0,Name}' from datasets where id='"+dataset+"'"),"Location");
  sql("insert into integration_grants(project_id,id,subject,profile,expires,author) select '"+id+
    "',gen_random_uuid(),'sample-'||i,'viewer',now()+interval '1 day','"+owner+"' from generate_series(1,2) i");
  const {grants}=await send("access-review");
  await send("revoke-selected",{grants:[grants[0],{id:randomUUID(),revision:1}]},412);
  assert.equal((await send("access-review")).grants.some(g=>g.revoked),false);
  assert.equal((await send("revoke-selected",{grants})).revoked,2);
  assert.ok((await send("access-review")).grants.every(g=>g.revoked));
  console.log("Missed delivery, atomic correction 25 → 27 → 25, stable field IDs and bulk revocation passed");
}

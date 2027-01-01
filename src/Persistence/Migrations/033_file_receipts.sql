-- Recover historical counts only when the completed staging job proves the input size.
update import_batches i set receipt=i.receipt||jsonb_build_object(
    'Unchanged',(j.options->>'count')::int-(i.receipt->>'Inserted')::int-(i.receipt->>'Updated')::int,
    'SchemaVersion',(j.options->>'schema')::int)
from project_jobs j where i.project_id=j.project_id and i.batch_id=j.id
    and i.receipt->>'Channel'='file' and not i.receipt ? 'Unchanged'
    and j.operation in ('file','migration') and j.options->>'target'=i.dataset_id::text
    and j.options->>'count'=j.result->>'loaded'
    and (j.options->>'count')::int >= (i.receipt->>'Inserted')::int+(i.receipt->>'Updated')::int;

update import_batches set receipt=receipt||'{"InputCountKnown":false}'::jsonb
where receipt->>'Channel'='file' and not receipt ? 'Unchanged';

-- Missing optional values can be absent or encoded as typed nulls in older observations.
create function same_delivery_values(a jsonb,b jsonb) returns boolean language sql immutable strict as $$
    select case when a=b then true else
      (a - array(select key from jsonb_each(a) where value->>'Kind'='null')) =
      (b - array(select key from jsonb_each(b) where value->>'Kind'='null'))
    end
$$;

-- Keep the existing staging, cutover and retry protocol. Record unchanged inputs at apply time.
create or replace function migrate_project(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare
 dst uuid:=(b->>'target')::uuid; src uuid:=(b->>'source')::uuid; plan project_jobs;
 n int; state jsonb; inserted_count int; changed_count int; matches int; backup uuid; total int;
 job uuid:=(b->>'job')::uuid; ver int:=(b->>'schema')::int; report jsonb; version_now bigint; delta bigint;
 chunk text:=encode(sha256(convert_to((b->'rows')::text,'utf8')),'hex');
begin
 select revision into strict version_now from projects where project_id=p;
 if a='inspect' then
   select count(*) filter(where o.id is null),count(*) filter(where o.id is not null and not same_delivery_values(data,o.payload)),
    count(*) filter(where o.id is not null and same_delivery_values(data,o.payload))
    into inserted_count,changed_count,matches
   from jsonb_to_recordset(b->'rows') x(at timestamptz,key text,data jsonb)
   left join observations o on o.observed_at=x.at and o.row_key=x.key and o.project_id=p and o.dataset_id=dst;
   return jsonb_build_object('inserted',inserted_count,'changed',changed_count,'unchanged',matches,
     'stamp',source_state(p,dst),'chunk',chunk);
 end if;
 if a in ('begin-migration','begin-file','template') then
   state:=source_state(p,dst);
   if state is null or ver is distinct from (select (definition->>'Version')::int from datasets
     where project_id=p and id=dst) then raise exception 'schema_conflict'; end if;
   if a='template' then
     if jsonb_typeof(b->'mapping') is distinct from 'object' or length(b::text)>32000 then
       raise exception 'invalid_request'; end if;
     insert into delivery_templates values(p,dst,ver,u,b->'mapping') on conflict(project_id,dataset_id,schema_version,owner_id)
       do update set settings=excluded.settings;
     return jsonb_build_object('id',dst);
   end if;
   total:=(b->>'count')::int;
   if total is null or total not between 1 and 600000 then raise exception 'invalid_request'; end if;
   if coalesce(jsonb_typeof(b->'chunks'),'')<>'array' or jsonb_array_length(b->'chunks') not between 1 and total
      or exists(select from jsonb_array_elements_text(b->'chunks') val where coalesce(val,'') !~ '^[a-f0-9]{64}$')
       then raise exception 'invalid_request'; end if;
   if state is distinct from b->'stamp' then raise exception 'stale_revision'; end if;
   if a='begin-migration' then
     backup:=(b->>'backup')::uuid;
     if src=dst or source_state(p,src) is null or exists(select from metric_versions where project_id=p
       and dataset_id=dst) or exists(select from observations where project_id=p and dataset_id=dst)
       or exists(select from grant_datasets gd join integration_grants g on gd.project_id=g.project_id and gd.grant_id=g.id
         where gd.project_id=p and gd.dataset_id=dst and not g.revoked and g.expires>now())
       then raise exception 'dependency'; end if;
     if not exists(select from project_jobs where id=backup and operation='backup' and project_id=p
         and stage='complete' and verified_at is not null and expires_at>now() and options->>'foreign' is null
         and result->'sources'->(src::text)=source_state(p,src)
     and (result->>'cutoff')::timestamptz >= coalesce((select last_changed_at from datasets where project_id=p
           and id=src),'-infinity'::timestamptz)) then raise exception 'dependency'; end if;
   else src:=null; end if;
   -- The same manifest can be recovered after the browser lost the begin response.
   select id into job from project_jobs where project_id=p and owner_id=u
     and operation in ('file','migration') and stage in ('staging','ready')
     and options->>'file'=b->>'file' and options->'chunks'=b->'chunks'
     and options->'stamp'=state and (options->>'target')::uuid=dst
     and (options->>'source')::uuid is not distinct from src
     and (options->>'count')::int=total and (options->>'schema')::int=ver
     and (src is null or (options->'original'=source_state(p,src)
       and (options->>'backup')::uuid=backup))
     order by updated_at desc,id limit 1;
   if found then return jsonb_build_object('id',job); end if;
   insert into project_jobs(id,project_id,owner_id,operation,input_revision,stage,options,result)
   values(k,p,u,case when src is null then 'file' else 'migration' end,version_now,'staging',
     jsonb_build_object('target',dst,'source',src,'backup',backup,'count',total,'schema',ver,
       'stamp',state,'original',source_state(p,src),'consumers',migration_state(p,src,dst),'file',b->>'file','chunks',b->'chunks'),
     '{"loaded":0,"position":0}');
   return jsonb_build_object('id',k);
 end if;
 if a='takeover' then
   if not exists(select from memberships where project_id=p and user_id=u and role='admin')
   then raise exception 'forbidden'; end if;
   update project_jobs j set owner_id=u,updated_at=now(),
     options=options||jsonb_build_object('previousOwner',j.owner_id)
     where project_id=p and id=job and operation='migration' and owner_id<>u
     and stage in ('staging','paused','ready','staged','compared','live')
     and not exists(select from memberships m join users x on x.id=m.user_id
         where m.project_id=p and m.user_id=j.owner_id and m.role='admin' and not x.blocked);
   if not found then raise exception 'dependency'; end if;
   return jsonb_build_object('id',job);
 end if;
 select * into plan from project_jobs where project_id=p and id=job and owner_id=u
   and operation in ('file','migration') for update;
 if not found then raise exception 'not_found'; end if;
 if plan.operation='migration' and not exists(select from memberships where project_id=p and user_id=u
    and role='admin') then raise exception 'forbidden'; end if;
 if a='abandon' and plan.stage in ('staged','compared') then
    update project_jobs set stage='abandoned',updated_at=now() where id=job;
    return jsonb_build_object('id',job);
 end if;
 if a='cancel-upload' and plan.stage in ('staging','paused','ready') then
    delete from staged_observations where job_id=job;
    update project_jobs set stage='cancelled',updated_at=now() where id=job;
    return jsonb_build_object('id',job);
 end if;
 if a='pause-upload' and plan.stage='staging' or a='resume-upload' and plan.stage='paused' then
    update project_jobs set stage=case when a='resume-upload' then 'staging' else 'paused' end,
      updated_at=now() where id=job;
    return jsonb_build_object('id',job);
 end if;
 if plan.input_revision<>version_now then raise exception 'stale_revision'; end if;
 src:=(plan.options->>'source')::uuid; dst:=(plan.options->>'target')::uuid;
 if source_state(p,dst) is distinct from plan.options->'stamp' or
    (src is not null and (source_state(p,src) is distinct from plan.options->'original'))
    then raise exception 'stale_revision'; end if;
 if a='stage' and plan.stage='staging' then
   if dst is distinct from (b->>'target')::uuid or ver is distinct from (plan.options->>'schema')::int
     then raise exception 'schema_conflict'; end if;
   if plan.options->'chunks'->>((plan.result->>'position')::int) is distinct from chunk
     then raise exception 'batch_conflict'; end if;
   insert into staged_observations select job,x.at,x.key,x.data
    from jsonb_to_recordset(b->'rows') x(at timestamptz,key text,data jsonb);
   get diagnostics n = row_count;
   n:=n+(plan.result->>'loaded')::int;
   total:=(plan.options->>'count')::int;
   if n>total or (n=total) is distinct from
       ((plan.result->>'position')::int+1=jsonb_array_length(plan.options->'chunks')) then raise exception 'invalid_request'; end if;
   update project_jobs set stage=case when n=total then 'ready' else 'staging' end,
     progress=n*90/total,result=jsonb_build_object('loaded',n,'position',(plan.result->>'position')::int+1),updated_at=now() where id=job;
   return jsonb_build_object('loaded',n);
 end if;
 if a='apply-file' and plan.stage='ready' then
   if src is not null and (case when plan.options->'consumers' ? 'projects' then consumer_state(p)
      else migration_state(p,src,dst) end)<>plan.options->'consumers' then raise exception 'stale_revision'; end if;
   ver:=(plan.options->>'schema')::int;
   if ver is distinct from (select (definition->>'Version')::int from datasets
       where project_id=p and id=dst) then raise exception 'schema_conflict'; end if;
   with written as (
     insert into observations(project_id,dataset_id,schema_version,observed_at,row_key,id,payload,revision,batch_id)
     select p,dst,ver,observed_at,row_key,gen_random_uuid(),payload,1,job from staged_observations where job_id=job
     on conflict(project_id,dataset_id,observed_at,row_key) do update set
       payload=excluded.payload,revision=observations.revision+1,batch_id=excluded.batch_id,schema_version=ver
       where not same_delivery_values(observations.payload,excluded.payload) returning revision
   ) select count(*) filter(where revision=1), count(*) filter(where revision>1) into inserted_count,changed_count from written;
   insert into import_batches(project_id,dataset_id,batch_id,fingerprint,receipt)
   select p,dst,job,'file:'||job,jsonb_build_object('BatchId',jsonb_build_object('Value',job),
    'Status','accepted','Inserted',inserted_count,'Updated',changed_count,'Rejected',0,'At',now(),
     'Unchanged',count(*)-inserted_count-changed_count,'SchemaVersion',ver,
    'Channel','file','Actor',u,'Start',min(observed_at),'End',max(observed_at))
    from staged_observations where job_id=job;
   if inserted_count+changed_count>0 then
     update datasets set last_changed_at=now(),last_imported_at=now() where project_id=p and id=dst;
     update projects set last_imported_at=now() where project_id=p;
   end if;
   delete from staged_observations where job_id=job;
   update project_jobs set stage=case when src is null then 'complete' else 'staged' end,updated_at=now(),
    options=jsonb_set(options,'{stamp}',source_state(p,dst)),progress=100,
    result=result||jsonb_build_object('inserted',inserted_count,'changed',changed_count) where id=job;
   return jsonb_build_object('id',job,'inserted',inserted_count,'changed',changed_count);
 end if;
 if src is null or plan.options->'consumers'<>(case when plan.options->'consumers' ? 'projects' then consumer_state(p)
      else migration_state(p,src,dst) end) then raise exception 'stale_revision'; end if;
 if a='compare' and plan.stage in ('staged','compared') then
   -- Project target values back to the original schema. EXCEPT ALL catches offsetting
   -- errors, missing fields, duplicate rows and changes beyond the displayed sample.
   with fields as (select array_agg(f#>>'{Key,Value}') keys from datasets,
       lateral jsonb_array_elements(definition->'Fields') f where project_id=p and id=src),
   original as (select observed_at,payload from observations where project_id=p and dataset_id=src),
   candidate as (select observed_at,coalesce((select jsonb_object_agg(key,value)
       from jsonb_each(payload) where key=any(fields.keys)),'{}'::jsonb) payload
       from observations cross join fields where project_id=p and dataset_id=dst)
   select count(*) into delta from ((table original except all table candidate)
       union all (table candidate except all table original)) differences;
   if exists(select from datasets l join datasets r using(project_id)
       where l.project_id=p and l.id=src and r.id=dst and
       (l.definition->>'TimeZone'<>r.definition->>'TimeZone' or l.definition->>'Grain'<>r.definition->>'Grain'))
       then raise exception 'dependency'; end if;
   report:=jsonb_build_object('differences',delta,'source',source_report(p,src),'target',source_report(p,dst));
   update project_jobs set result=report,stage='compared',updated_at=now() where id=job;
   return report;
 end if;
 if a='cutover' and plan.stage='compared' or a='rollback' and plan.stage='live' then
   if a='cutover' and plan.result->>'differences' is distinct from '0' then raise exception 'dependency'; end if;
   if coalesce(length(trim(b->>'reason')),0) not between 1 and 240 or not exists(
     select from project_jobs where id=(plan.options->>'backup')::uuid and stage='complete'
       and expires_at>now() and verified_at is not null) then raise exception 'dependency'; end if;
   update project_jobs set stage=case when a='cutover' then 'live' else 'reverted' end,
     result=result||jsonb_build_object(a,b->>'reason'),updated_at=now() where id=job;
   return jsonb_build_object('id',job);
 end if;
 raise exception 'stale_revision';
end $$;

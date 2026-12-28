-- Each value is pinned to one schema version. Templates store heading choices, never uploaded records.
create table delivery_templates(
 project_id uuid references projects, dataset_id uuid, schema_version int, owner_id uuid references users,
 settings jsonb not null, primary key(project_id,dataset_id,schema_version,owner_id),
 foreign key(project_id,dataset_id,schema_version) references dataset_schemas
);
create function source_state(p uuid,d uuid) returns jsonb language sql stable as $$
 select jsonb_build_array(revision,last_changed_at,last_imported_at) from datasets
 where project_id=p and id=d and not (definition->>'Archived')::boolean
$$;
create function consumer_state(p uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('projects',(select revision from projects where project_id=p),
  'metrics',(select jsonb_object_agg(id,version) from metrics where project_id=p),
  'dashboards',(select jsonb_object_agg(id,revision) from dashboards where project_id=p),
  'grants',(select jsonb_object_agg(id,revision) from integration_grants where project_id=p and not revoked))
$$;
create function source_report(p uuid,d uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('rows',count(*),'first',min(observed_at),'last',max(observed_at),
  'totals',(select jsonb_object_agg(key,total) from (select f.key,sum((f.value->>'Text')::numeric)::text total
   from observations x cross join lateral jsonb_each(x.payload) f
   where x.project_id=p and x.dataset_id=d and f.value->>'Kind'='number' group by f.key) numbers),
  'groups',(select coalesce(jsonb_agg(g),'[]') from (
   select f->'Key'->>'Value' field,o.payload->(f->'Key'->>'Value')->>'Text' value,count(*) n
   from observations o join datasets ds on ds.id=o.dataset_id and ds.project_id=o.project_id
   cross join lateral jsonb_array_elements(ds.definition->'Fields') f
   where o.project_id=p and o.dataset_id=d and f->>'Type'<>'number' group by 1,2 order by 1,2 limit 200
   ) g))
 from observations where project_id=p and dataset_id=d
$$;
create function migration_panel(p uuid,u uuid) returns jsonb language sql stable as $$
 select jsonb_build_object(
 'templates',coalesce((select jsonb_agg(to_jsonb(t)-'owner_id') from delivery_templates t
    where project_id=p and owner_id=u),'[]'),
 'jobs',coalesce((select jsonb_agg(items) from (select id,operation,stage,options,result,progress,updated_at
    from project_jobs where project_id=p and owner_id=u and operation in ('migration','file')
    order by updated_at desc limit 50) items),'[]'),
 'verified',(select id from project_jobs where project_id=p and operation='backup' and stage='complete'
    and verified_at is not null and expires_at>now() order by created_at desc limit 1),
 'writers',(select count(*) from integration_grants where project_id=p and profile='writer'
   and not revoked and expires>now()),
 'impact',coalesce((select jsonb_agg(s) from (
   select distinct v.dataset_id,m.code,m.id metric_id,v.version,v.definition->>'Unit' as unit,
   b.id as dashboard,b.name,w.revision,
   coalesce(w.revision=b.draft,false) draft,coalesce(w.revision=b.published,false) published
   from metric_versions v join metrics m on m.id=v.metric_id and m.project_id=v.project_id
   left join widget_metrics w on w.project_id=v.project_id and w.metric_id=v.metric_id and w.version=v.version
   left join dashboards b on b.project_id=v.project_id and b.id=w.dashboard_id
   where v.project_id=p order by 1,2,4 desc limit 1000) s),'[]'))
$$;

create table staged_observations (
 job_id uuid references project_jobs, observed_at timestamptz not null,row_key text collate "C",
 payload jsonb not null, primary key(job_id,observed_at,row_key)
);

create function migrate_project(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare
 dst uuid:=(b->>'target')::uuid; src uuid:=(b->>'source')::uuid; plan project_jobs;
 n int; state jsonb; inserted_count int; changed_count int; matches int; backup uuid; total int;
 job uuid:=(b->>'job')::uuid; ver int:=(b->>'schema')::int; report jsonb; version_now bigint;
begin
 select revision into strict version_now from projects where project_id=p;
 if a='inspect' then
   select count(*) filter(where o.id is null),count(*) filter(where o.id is not null and data<>o.payload),
    count(*) filter(where o.id is not null and data=o.payload)
    into inserted_count,changed_count,matches
   from jsonb_to_recordset(b->'rows') x(at timestamptz,key text,data jsonb)
   left join observations o on o.observed_at=x.at and o.row_key=x.key and o.project_id=p and o.dataset_id=dst;
   return jsonb_build_object('inserted',inserted_count,'changed',changed_count,'unchanged',matches,
     'stamp',source_state(p,dst));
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
   if total is null or total not between 1 and 100000 then raise exception 'invalid_request'; end if;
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
         and (result->>'cutoff')::timestamptz >= coalesce((select last_changed_at from datasets where project_id=p
           and id=src),'-infinity'::timestamptz)) then raise exception 'dependency'; end if;
   else src:=null; end if;
   insert into project_jobs(id,project_id,owner_id,operation,input_revision,stage,options,result)
   values(k,p,u,case when src is null then 'file' else 'migration' end,version_now,'staging',
     jsonb_build_object('target',dst,'source',src,'backup',backup,'count',total,'schema',ver,
       'stamp',state,'original',source_state(p,src),'consumers',consumer_state(p),'file',b->>'file'),
     '{"loaded":0}');
   return jsonb_build_object('id',k);
 end if;
 select * into plan from project_jobs where project_id=p and id=job and owner_id=u
   and operation in ('file','migration') for update;
 if not found then raise exception 'not_found'; end if;
 if plan.operation='migration' and not exists(select from memberships where project_id=p and user_id=u
    and role='admin') then raise exception 'forbidden'; end if;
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
   insert into staged_observations select job,x.at,x.key,x.data
    from jsonb_to_recordset(b->'rows') x(at timestamptz,key text,data jsonb);
   get diagnostics n = row_count;
   n:=n+(plan.result->>'loaded')::int;
   total:=(plan.options->>'count')::int;
   if n>total then raise exception 'invalid_request'; end if;
   update project_jobs set stage=case when n=total then 'ready' else 'staging' end,
     progress=n*90/total,result=jsonb_build_object('loaded',n),updated_at=now() where id=job;
   return jsonb_build_object('loaded',n);
 end if;
 if a='apply-file' and plan.stage='ready' then
   if src is not null and consumer_state(p)<>plan.options->'consumers' then raise exception 'stale_revision'; end if;
   ver:=(plan.options->>'schema')::int;
   with written as (
     insert into observations(project_id,dataset_id,schema_version,observed_at,row_key,id,payload,revision,batch_id)
     select p,dst,ver,observed_at,row_key,gen_random_uuid(),payload,1,job from staged_observations where job_id=job
     on conflict(project_id,dataset_id,observed_at,row_key) do update set
       payload=excluded.payload,revision=observations.revision+1,batch_id=excluded.batch_id,schema_version=ver
       where observations.payload<>excluded.payload returning revision
   ) select count(*) filter(where revision=1), count(*) filter(where revision>1) into inserted_count,changed_count from written;
   insert into import_batches(project_id,dataset_id,batch_id,fingerprint,receipt)
   select p,dst,job,'file:'||job,jsonb_build_object('BatchId',jsonb_build_object('Value',job),
    'Status','accepted','Inserted',inserted_count,'Updated',changed_count,'Rejected',0,'At',now(),
    'Channel','file','Actor',u,'Start',min(observed_at),'End',max(observed_at))
    from staged_observations where job_id=job;
   update datasets set last_changed_at=now(),last_imported_at=now() where project_id=p and id=dst;
   update projects set last_imported_at=now() where project_id=p;
   delete from staged_observations where job_id=job;
   update project_jobs set stage=case when src is null then 'complete' else 'staged' end,updated_at=now(),
    options=jsonb_set(options,'{stamp}',source_state(p,dst)),progress=100,
    result=result||jsonb_build_object('inserted',inserted_count,'changed',changed_count) where id=job;
   return jsonb_build_object('id',job,'inserted',inserted_count,'changed',changed_count);
 end if;
 if src is null or plan.options->'consumers'<>consumer_state(p) then raise exception 'stale_revision'; end if;
 if a='compare' and plan.stage in ('staged','compared') then
   report:=jsonb_build_object('source',source_report(p,src),'target',source_report(p,dst));
   update project_jobs set result=report,stage='compared',updated_at=now() where id=job;
   return report;
 end if;
 if a='cutover' and plan.stage='compared' or a='rollback' and plan.stage='live' then
   if coalesce(length(trim(b->>'reason')),0) not between 1 and 240 or not exists(
     select from project_jobs where id=(plan.options->>'backup')::uuid and stage='complete'
       and expires_at>now() and verified_at is not null) then raise exception 'dependency'; end if;
   update project_jobs set stage=case when a='cutover' then 'live' else 'reverted' end,
     result=result||jsonb_build_object(a,b->>'reason'),updated_at=now() where id=job;
   return jsonb_build_object('id',job);
 end if;
 raise exception 'stale_revision';
end $$;
create table migration_switches(
 project_id uuid references projects, request_id uuid,user_id uuid references users,job_id uuid references project_jobs,
 primary key(project_id,request_id,user_id)
);

create or replace function workspace_run(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare response jsonb; prior project_requests; digest bytea:=sha256(convert_to(b::text,'utf8'));
begin
 if k is null then
   if a='migration-panel' then return migration_panel(p,u); end if;
   if a='backups' then return backup_panel(p,u); end if;
   raise exception 'invalid_request';
 end if;
 if a='inspect' then return migrate_project(p,u,a,k,b); end if;
 select * into prior from project_requests where project_id=p and user_id=u and id=k;
 if found then
   if prior.operation<>a or prior.fingerprint<>digest then raise exception 'batch_conflict'; end if;
   return prior.receipt;
 end if;
 if a in ('begin-file','begin-migration','template','stage','pause-upload','resume-upload','cancel-upload',
   'apply-file','compare','cutover','rollback') then
   response:=migrate_project(p,u,a,k,b);
 else response:=backup_command(p,u,a,k,b); end if;
 insert into project_requests values(p,u,k,a,digest,response);
 insert into audit_entries(project_id,actor,action,resource,result,channel)
 values(p,u::text,a,coalesce(response->>'account',response->>'id',k::text),'ok','workspace');
 return response;
end $$;

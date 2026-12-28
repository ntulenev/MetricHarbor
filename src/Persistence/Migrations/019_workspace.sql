create index observed_page on observations(project_id,dataset_id,observed_at desc,id);
create index correction_page on correction_batches(project_id,at desc,id);
create index delivery_page on project_jobs(project_id,owner_id,updated_at desc,id)
 where operation in ('file','migration');

-- Snapshot affected dependencies. A grant without explicit scope covers both sources.
create function migration_state(p uuid,src uuid,dst uuid) returns jsonb language sql stable as $$
 with versions as (
   select metric_id,version from metric_versions where project_id=p and dataset_id in (src,dst)
 )
 select jsonb_build_object('metrics',(select jsonb_object_agg(id,version) from metrics
   where project_id=p and id in (select metric_id from versions)),
   'dashboards',(select jsonb_object_agg(id,revision) from dashboards d where project_id=p and exists(
     select from widget_metrics w join versions v using(metric_id,version)
     where w.project_id=p and w.dashboard_id=d.id and w.revision in (d.draft,d.published))),
   'grants',(select jsonb_object_agg(g.id,g.revision) from integration_grants g where g.project_id=p
     and not g.revoked and (not exists(select from grant_datasets where project_id=p and grant_id=g.id)
     or exists(select from grant_datasets where project_id=p and grant_id=g.id and dataset_id in (src,dst)))))
$$;

create function migration_page(p uuid,u uuid,args jsonb) returns jsonb language sql stable as $$
 with access as (select exists(select from memberships where project_id=p and user_id=u and role='admin') admin,
   (args->>'dataset')::uuid source_id),
 recent as (
   select id,updated_at,stage in ('staging','paused','ready','staged','compared','live') active
   from project_jobs j,access where project_id=p and operation in ('migration','file') and
     (owner_id=u or (admin and operation='migration' and stage in ('staging','paused','ready','staged','compared','live')
       and not exists(select from memberships m join users x on x.id=m.user_id
         where m.project_id=p and m.user_id=j.owner_id and m.role='admin' and not x.blocked)))
   order by active desc,updated_at desc,id limit 26 offset (args->>'offset')::int
 ), bindings as (
   select v.dataset_id,m.code,m.id metric_id,v.version,v.definition->>'Unit' as unit,
     b.id as dashboard,b.name,w.revision,w.widget_id,
     coalesce(w.revision=b.draft,false) draft,coalesce(w.revision=b.published,false) published
   from metric_versions v join metrics m on m.id=v.metric_id and m.project_id=v.project_id
   left join widget_metrics w on w.project_id=v.project_id and w.metric_id=v.metric_id and w.version=v.version
   left join dashboards b on b.project_id=v.project_id and b.id=w.dashboard_id
   cross join access where v.project_id=p and (source_id is null or v.dataset_id=source_id)
   order by v.dataset_id,m.code,v.version desc,b.id,w.revision desc,w.widget_id
   limit 26 offset (args->>'impact')::int
 )
 select jsonb_build_object(
   'sourceRows',case when source_id is not null then
     (select count(*) from observations where project_id=p and dataset_id=source_id) end,
   'more',(select count(*)>25 from recent),'moreImpact',(select count(*)>25 from bindings),
   'templates',coalesce((select jsonb_agg(to_jsonb(t)-'owner_id') from delivery_templates t
      where project_id=p and owner_id=u),'[]'),
   'jobs',coalesce((select jsonb_agg(jsonb_build_object('id',j.id,'operation',operation,'stage',stage,
      'options',options-array['chunks','consumers','original','stamp','previousOwner'],
      'result',case when stage in ('live','compared') then result else result-'source'-'target' end,
      'progress',progress,'updated_at',j.updated_at,'takeover',owner_id<>u)
        order by a.active desc,j.updated_at desc,j.id)
      from (select * from recent order by active desc,updated_at desc,id limit 25) a join project_jobs j using(id)),'[]'),
   'verified',(select id from project_jobs where project_id=p and operation='backup' and stage='complete'
      and options->>'foreign' is null and verified_at is not null and expires_at>now() order by created_at desc limit 1),
   'writers',(select count(*) from integration_grants where project_id=p and profile='writer'
      and not revoked and expires>now()),
   'grants',case when admin then coalesce((select jsonb_agg(q) from (
      select g.id,g.profile,g.subject,gd.dataset_id from integration_grants g
      left join grant_datasets gd on gd.project_id=g.project_id and gd.grant_id=g.id
      where g.project_id=p and not g.revoked and g.expires>now()
      and (source_id is null or gd.dataset_id is null or gd.dataset_id=source_id)
      order by g.id,gd.dataset_id limit 26 offset (args->>'impact')::int) q),'[]') else '[]' end,
   'impact',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('page',x.page,'widget',x.title)
         order by s.dataset_id,s.code,s.version desc,s.dashboard,s.revision desc,s.widget_id)
     from (select * from bindings limit 25) s
     left join dashboard_revisions r on r.project_id=p and r.dashboard_id=s.dashboard and r.revision=s.revision
     left join lateral (select pg->>'Name' page,wd->>'Title' title
       from jsonb_array_elements(r.definition#>'{Design,Pages}') pg,
       jsonb_array_elements(pg->'Sections') sec,jsonb_array_elements(sec->'Widgets') wd
       where wd#>>'{Id,Value}'=s.widget_id::text limit 1) x on true),'[]'))
 from access
$$;
create or replace function migration_panel(p uuid,u uuid) returns jsonb language sql stable as $$
 select migration_page(p,u,'{}')
$$;

create or replace function daily_command(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare
  boundary timestamptz; anchor uuid:=(b->>'cursor')::uuid;
  day_start timestamptz:=nullif(b->>'date','')::date::timestamp at time zone 'UTC';
  d uuid:=(b->>'dataset')::uuid; t uuid:=(b->>'owner')::uuid; n int; r int; data jsonb;
  f text:=b->>'field'; note text:=trim(b->>'reason'); prev uuid:=(b->>'correction')::uuid;
  changes jsonb:=b->'changes'; old correction_batches;
begin
  if a='history' then
    select coalesce(jsonb_agg(q),'[]') into data from (
      select revision, definition->>'PublishedAt' as published,definition->'Design' as design
      from dashboard_revisions
      where project_id=p and dashboard_id=(b->>'dashboard')::uuid and definition->>'PublishedAt' is not null
      and revision<coalesce((b->>'before')::bigint,9223372036854775807)
      order by revision desc limit 10) q;
    return jsonb_build_object('items',data);
  end if;
  if a='revoke-selected' then
    n:=jsonb_array_length(b->'grants');
    if n is null or n not between 1 and 100 then raise exception 'invalid_request'; end if;
    with removed as (
      update integration_grants g set revoked=true,revision=g.revision+1
      from jsonb_to_recordset(b->'grants') s(id uuid,revision bigint)
      where g.project_id=p and g.id=s.id and g.revision=s.revision and not revoked returning g.id)
    insert into audit_entries(project_id,actor,action,resource,result,channel)
      select p,u::text,'grant.revoke',id::text,'ok','workspace' from removed;
    get diagnostics r = row_count;
    if r<>n then raise exception 'stale_revision'; end if;
    return jsonb_build_object('revoked',n);
  end if;
  if source_state(p,d) is null then raise exception 'not_found'; end if;
  if a='label-field' then
    select definition into data from datasets where project_id=p and id=d and revision=(b->>'revision')::bigint;
    if not found then raise exception 'stale_revision'; end if;
    select pos-1 into n from jsonb_array_elements(data->'Fields') with ordinality h(col,pos)
      where col->'Id'->>'Value'=b->>'field';
    if n is null or coalesce(length(trim(b->>'label')),0) not between 1 and 160 then
      raise exception 'invalid_request'; end if;
    update datasets set revision=revision+1,definition=jsonb_set(jsonb_set(definition,
      array['Fields',n::text,'Name'],to_jsonb(trim(b->>'label'))),'{Revision}',to_jsonb(revision+1))
      where project_id=p and id=d;
    return jsonb_build_object('id',d,'field',b->>'field','previous',data->'Fields'->n->>'Name','label',b->>'label');
  end if;
  if a='expect' then
    n:=(b->>'hours')::int;
    if n is null or n not between 0 and 8760 then raise exception 'invalid_request'; end if;
    if n=0 then delete from delivery_expectations where project_id=p and dataset_id=d;
    else
      if not exists(select from memberships join users on id=user_id where project_id=p and user_id=t
        and role in ('editor','admin') and not blocked) then raise exception 'invalid_request'; end if;
      insert into delivery_expectations values(p,d,t,n) on conflict(project_id,dataset_id)
        do update set owner_id=t,hours=n;
    end if;
    return jsonb_build_object('id',d);
  end if;
  if a='find-rows' then
   if anchor is not null then
     select observed_at into boundary from observations where project_id=p and dataset_id=d and id=anchor;
     if not found then raise exception 'stale_revision'; end if;
   end if;
    select coalesce(jsonb_agg(q),'[]') into data from (
      select id,observed_at,payload,batch_id,revision from observations where project_id=p and dataset_id=d
        and (nullif(b->>'row','') is null or id=nullif(b->>'row','')::uuid)
      and (nullif(b->>'batch','') is null or batch_id=nullif(b->>'batch','')::uuid)
        and (day_start is null or (observed_at>=day_start and observed_at<day_start+interval '24 hours'))
     and (anchor is null or (observed_at<=boundary and (observed_at<boundary or id>anchor)))
     and (nullif(b->>'term','') is null or case when nullif(b->>'dimension','') is not null then
       payload->(b->>'dimension')->>'Kind'<>'null' and payload->(b->>'dimension')->>'Text'=b->>'term'
       else exists(select from jsonb_each(payload) where value->>'Kind'<>'null' and value->>'Text'=b->>'term') end)
     order by observed_at desc,id limit 101 offset case when anchor is null then
       greatest(0,coalesce((b->>'offset')::int,0)) else 0 end) q;
    return jsonb_build_object('rows',data,'stamp',source_state(p,d));
  end if;
  if coalesce(length(note),0) not between 1 and 240 then raise exception 'invalid_request'; end if;
  if a='correct' then
    if source_state(p,d) is distinct from b->'stamp' then raise exception 'stale_revision'; end if;
    n:=jsonb_array_length(changes);
    if n is null or n not between 1 and 100 or not exists(select from datasets dset,
        jsonb_array_elements(dset.definition->'Fields') col
        where dset.project_id=p and dset.id=d and col->'Key'->>'Value'=f and col->>'Type'='number'
          and not (col->>'KeyPart')::boolean) then raise exception 'invalid_request'; end if;

    insert into correction_batches(project_id,dataset_id,id,author,reason,field) values(p,d,k,u,note,f);
    insert into correction_changes select p,d,k,o.id,o.payload,o.revision+1,o.schema_version
      from observations o join jsonb_to_recordset(changes) c(id uuid,revision bigint)
      on o.id=c.id and o.revision=c.revision where o.project_id=p and o.dataset_id=d;
    get diagnostics r = row_count;
    if r<>n then raise exception 'stale_revision'; end if;
    update observations o set revision=o.revision+1,
      schema_version=(select (definition->>'Version')::int from datasets where project_id=p and id=d),
      payload=jsonb_set(o.payload,array[f],
      jsonb_build_object('Kind','number','Text',c.value))
      from jsonb_to_recordset(changes) c(id uuid,value text)
      where o.project_id=p and o.dataset_id=d and o.id=c.id;
  elsif a='undo' then
    select * into old from correction_batches where project_id=p and dataset_id=d and id=prev for update;
    if not found or old.reversed_at is not null then raise exception 'stale_revision'; end if;
    select count(*) into n from correction_changes where project_id=p and dataset_id=d and correction=prev;
    update observations o set revision=o.revision+1,payload=c.previous,
     schema_version=coalesce(c.previous_version,o.schema_version) from correction_changes c
      where c.project_id=p and c.dataset_id=d and c.correction=prev
      and o.project_id=p and o.dataset_id=d and o.id=c.observation and o.revision=c.expected;
    get diagnostics r = row_count;
    if n=0 or r<>n then raise exception 'stale_revision'; end if;
    update correction_batches set reversed_at=now() where project_id=p and dataset_id=d and id=prev;
    k:=prev;
  else raise exception 'invalid_request'; end if;
  update datasets set last_changed_at=clock_timestamp() where project_id=p and id=d;
  return jsonb_build_object('id',k,'count',n,'reason',note);
end $$;
create or replace function health_page(p uuid,skip_count int,u uuid) returns jsonb language sql stable as $$
with history as (select id,dataset_id,at,field,reason,reversed_at
  from correction_batches where project_id=p order by at desc,id limit 26 offset skip_count)
select jsonb_build_object(
  'datasets',coalesce((select jsonb_agg(q order by q.name) from (
    select d.id,d.definition->>'Name' as name,d.last_imported_at,d.last_changed_at,
      e.owner_id,e.hours,x.dataset_id is not null as overdue,
      (select min(observed_at) from observations o where o.project_id=p and o.dataset_id=d.id) as first,
      (select max(observed_at) from observations o where o.project_id=p and o.dataset_id=d.id) as last,
      (select jsonb_agg(item) from (select batch_id,at,receipt->>'Status' as status,receipt->>'Rejected' as rejected
        from import_batches where project_id=p and dataset_id=d.id and receipt->>'Status'<>'accepted'
        order by at desc limit 10) item) as issues
    from datasets d left join delivery_expectations e on e.project_id=p and e.dataset_id=d.id
    left join missed_deliveries x on x.project_id=p and x.dataset_id=d.id
    where d.project_id=p and not (d.definition->>'Archived')::boolean
  ) q),'[]'),
  'owners',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name)) from users
    join memberships on id=user_id where project_id=p and role in ('editor','admin') and not blocked),'[]'),
  'more',(select count(*)>25 from history),
 'changes',coalesce((select jsonb_agg(q) from (select * from history order by at desc,id limit 25) q),'[]'))
$$;
create or replace function health_panel(p uuid) returns jsonb language sql stable as $$
 select health_page(p,0,null)
$$;

create or replace function migrate_project(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare
 dst uuid:=(b->>'target')::uuid; src uuid:=(b->>'source')::uuid; plan project_jobs;
 n int; state jsonb; inserted_count int; changed_count int; matches int; backup uuid; total int;
 job uuid:=(b->>'job')::uuid; ver int:=(b->>'schema')::int; report jsonb; version_now bigint; delta bigint;
 chunk text:=encode(sha256(convert_to((b->'rows')::text,'utf8')),'hex');
begin
 select revision into strict version_now from projects where project_id=p;
 if a='inspect' then
   select count(*) filter(where o.id is null),count(*) filter(where o.id is not null and data<>o.payload),
    count(*) filter(where o.id is not null and data=o.payload)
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

create or replace function workspace_run(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare response jsonb; prior project_requests; digest bytea:=sha256(convert_to(b::text,'utf8'));
begin
 if k is null then
    if a='access-review' then return review_panel(p); end if;
    if a='health' then return health_panel(p); end if;
    if a='migration-panel' then return migration_panel(p,u); end if;
   if a='backups' then return backup_panel(p,u); end if;
   raise exception 'invalid_request';
 end if;
 if a in ('find-rows','history') then return daily_command(p,u,a,k,b); end if;
  if a='inspect' then return migrate_project(p,u,a,k,b); end if;
 select * into prior from project_requests where project_id=p and user_id=u and id=k;
 if found then
   if prior.operation<>a or prior.fingerprint<>digest then raise exception 'batch_conflict'; end if;
   return prior.receipt;
 end if;
 if a in ('correct','undo','expect','revoke-selected','label-field') then
    response:=daily_command(p,u,a,k,b);
  elsif a in ('begin-file','begin-migration','template','stage','pause-upload','resume-upload','cancel-upload',
   'apply-file','abandon','takeover','compare','cutover','rollback') then
   response:=migrate_project(p,u,a,k,b);
 else response:=backup_command(p,u,a,k,b); end if;
 if a='configuration' and nullif(b->>'dashboard','') is not null then
   if not exists(select from dashboards where project_id=p and id=(b->>'dashboard')::uuid and published is not null)
   then raise exception 'not_found'; end if;
   update project_jobs set options=options||jsonb_build_object('dashboard',b->>'dashboard')
     where project_id=p and id=k;
 end if;
 insert into project_requests values(p,u,k,a,digest,response);
 insert into audit_entries(project_id,actor,action,resource,result,channel)
 values(p,u::text,a,coalesce(response->>'account',response->>'id',k::text),'ok','workspace');
 return response;
end $$;

create or replace function backup_panel(p uuid,u uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('canBackup',backup_access(p,u,true),
 'operators',coalesce((select jsonb_agg(user_id) from backup_operators where project_id=p),'[]'),
 'schedule',(select to_jsonb(s) from backup_schedules s where s.project_id=p),
 'jobs',coalesce((select jsonb_agg(item) from (
 select to_jsonb(j)-'options'-'lease'-'deadline' as item from project_jobs j where j.project_id=p
      and j.operation in ('backup','configuration','verify','recover','expire')
 order by created_at desc limit 100) q),'[]'))
$$;

create table delivery_expectations (
  project_id uuid, dataset_id uuid, owner_id uuid references users, hours int check(hours between 1 and 8760),
  primary key(project_id,dataset_id), foreign key(project_id,dataset_id) references datasets
);
create view missed_deliveries as
select d.project_id,d.id dataset_id,d.code,e.owner_id,d.last_imported_at,e.hours
from datasets d join projects p using(project_id)
join delivery_expectations e on e.project_id=d.project_id and e.dataset_id=d.id
where not p.archived and not (d.definition->>'Archived')::boolean and
  (d.last_imported_at is null or d.last_imported_at+make_interval(hours=>e.hours)<now());
create table correction_batches (
  project_id uuid,dataset_id uuid,id uuid,author uuid references users, reason text not null,
  field text not null, at timestamptz not null default now(),reversed_at timestamptz,
  primary key(project_id,dataset_id,id),foreign key(project_id,dataset_id) references datasets
);
create table correction_changes (
  project_id uuid,dataset_id uuid,correction uuid,observation uuid,
  previous jsonb, expected bigint not null, primary key(project_id,dataset_id,correction,observation),
  foreign key(project_id,dataset_id,correction) references correction_batches
);

create function health_panel(p uuid) returns jsonb language sql stable as $$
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
  'changes',coalesce((select jsonb_agg(q) from (select id,dataset_id,at,field,reason,reversed_at
    from correction_batches where project_id=p order by at desc limit 50) q),'[]'))
$$;
create function review_panel(p uuid) returns jsonb language sql stable as $$
select jsonb_build_object(
  'members',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'role',role,'blocked',blocked,
    'last',(select max(at) from audit_entries where project_id=p and actor=t.id::text)))
    from users t join memberships on t.id=user_id where project_id=p),'[]'),
  'grants',coalesce((select jsonb_agg(q) from (select id,subject,profile,expires,last_used,revoked,revision
    from integration_grants where project_id=p order by revoked, expires) q),'[]'))
$$;
create function daily_command(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare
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
    select coalesce(jsonb_agg(q),'[]') into data from (
      select id,observed_at,payload,batch_id,revision from observations where project_id=p and dataset_id=d
        and (nullif(b->>'batch','') is null or batch_id=nullif(b->>'batch','')::uuid)
        and (nullif(b->>'date','') is null or (observed_at at time zone 'UTC')::date=nullif(b->>'date','')::date)
        and (nullif(b->>'term','') is null or exists(select from jsonb_each(payload)
          where value->>'Kind'<>'number' and value->>'Text'=b->>'term'))
        order by observed_at desc,id limit 101) q;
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
    insert into correction_changes select p,d,k,o.id,o.payload,o.revision+1
      from observations o join jsonb_to_recordset(changes) c(id uuid,revision bigint)
      on o.id=c.id and o.revision=c.revision where o.project_id=p and o.dataset_id=d;
    get diagnostics r = row_count;
    if r<>n then raise exception 'stale_revision'; end if;
    update observations o set revision=o.revision+1,payload=jsonb_set(o.payload,array[f],
      jsonb_build_object('Kind','number','Text',c.value))
      from jsonb_to_recordset(changes) c(id uuid,value text)
      where o.project_id=p and o.dataset_id=d and o.id=c.id;
  elsif a='undo' then
    select * into old from correction_batches where project_id=p and dataset_id=d and id=prev for update;
    if not found or old.reversed_at is not null then raise exception 'stale_revision'; end if;
    select count(*) into n from correction_changes where project_id=p and dataset_id=d and correction=prev;
    update observations o set revision=o.revision+1,payload=c.previous from correction_changes c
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
   'apply-file','compare','cutover','rollback') then
   response:=migrate_project(p,u,a,k,b);
 else response:=backup_command(p,u,a,k,b); end if;
 insert into project_requests values(p,u,k,a,digest,response);
 insert into audit_entries(project_id,actor,action,resource,result,channel)
 values(p,u::text,a,coalesce(response->>'account',response->>'id',k::text),'ok','workspace');
 return response;
end $$;

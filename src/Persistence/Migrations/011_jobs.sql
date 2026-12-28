-- Work is claimed by an independent operator process. Web requests never receive a storage key.
create table backup_operators (
 project_id uuid references projects, user_id uuid references users,
 primary key(project_id,user_id)
);
create table project_jobs (
 id uuid primary key, project_id uuid not null references projects, owner_id uuid not null references users,
 operation text not null, input_revision bigint not null, options jsonb not null default '{}',
 stage text not null default 'queued', attempt int not null default 0,
 progress int not null default 0 check (progress between 0 and 100), lease uuid, deadline timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 result jsonb not null default '{}', expires_at timestamptz, verified_at timestamptz
);
create index jobs_by_project on project_jobs(project_id,created_at desc);
create index jobs_by_stage on project_jobs(stage,deadline);
create table project_requests (
 project_id uuid references projects, user_id uuid references users, id uuid, operation text not null,
 fingerprint bytea not null, receipt jsonb not null, primary key(project_id,user_id,id)
);
create table backup_schedules(
 project_id uuid primary key references projects, owner_id uuid references users, due timestamptz,
 days int not null check(days between 1 and 365)
);

create function backup_access(p uuid,u uuid,full_access boolean) returns boolean language sql stable as $$
 select exists(select from projects x join memberships m using(project_id) join users t on t.id=m.user_id
   where x.project_id=p and not x.archived and t.id=u and not t.blocked and m.role='admin'
   and (not full_access or exists(select from backup_operators where project_id=p and user_id=u)))
$$;

create function backup_panel(p uuid,u uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('canBackup',backup_access(p,u,true),
 'operators',coalesce((select jsonb_agg(user_id) from backup_operators where project_id=p),'[]'),
 'schedule',(select to_jsonb(s) from backup_schedules s where s.project_id=p),
 'jobs',coalesce((select jsonb_agg(item) from (
 select to_jsonb(j)-'options'-'lease'-'deadline' as item from project_jobs j where j.project_id=p
 order by created_at desc limit 100) q),'[]'))
$$;

create function backup_command(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare ref uuid:=(b->>'id')::uuid; src project_jobs; r bigint; d int;
begin
 select revision into strict r from projects where project_id=p;
 if a in ('grant-backup','revoke-backup') then
    if not exists(select from users where id=u and portal and not blocked) then raise exception 'forbidden'; end if;
    if a='grant-backup' then
      if not backup_access(p,ref,false) then raise exception 'forbidden'; end if;
      insert into backup_operators values(p,ref) on conflict do nothing;
    else
      delete from backup_operators where project_id=p and user_id=ref;
      delete from backup_schedules where project_id=p and owner_id=ref;
    end if;
    return jsonb_build_object('account',ref);
 end if;
 if a in ('cancel','retry') then
    select * into src from project_jobs where project_id=p and id=ref for update;
    if not found or src.owner_id<>u or src.operation not in ('backup','verify','recover','configuration','expire')
      then raise exception 'not_found'; end if;
    if a='cancel' and src.stage not in ('queued','working') or
       a='retry' and src.stage not in ('failed','cancelled') then raise exception 'stale_revision'; end if;
    if a='retry' and not backup_access(p,u,src.operation<>'configuration') then raise exception 'forbidden'; end if;
    update project_jobs set stage=case when a='cancel' then 'cancelled' else 'queued' end,
      updated_at=now(), lease=null, deadline=null, progress=0, result='{}',input_revision=r where id=ref;
    return jsonb_build_object('id',ref);
 end if;
 if a in ('recover','verify','expire') then
    select * into src from project_jobs where project_id=p and id=ref and operation in ('backup','configuration')
      and stage='complete' and (expires_at>now() or a='expire');
    if not found then raise exception 'not_found'; end if;
    if src.operation='backup' and not backup_access(p,u,true) then raise exception 'forbidden'; end if;
    if a='recover' and (src.verified_at is null or coalesce(b->>'slug','') !~ '^[a-z][a-z0-9_-]{0,63}$'
       or length(trim(coalesce(b->>'name',''))) not between 1 and 160) then raise exception 'invalid_request'; end if;
    if a='expire' and src.verified_at is not null and not exists(select from project_jobs
       where project_id=p and operation=src.operation and id<>ref and verified_at is not null
       and stage='complete' and expires_at>now()) then raise exception 'dependency'; end if;
 elsif a in ('backup','schedule') then
    if not backup_access(p,u,true) then raise exception 'forbidden'; end if;
 elsif a<>'configuration' then raise exception 'invalid_request';
 end if;
 if a='schedule' then
    d:=(b->>'days')::int;
    if d is null or d not between 0 and 365 then raise exception 'invalid_request'; end if;
    if d=0 then delete from backup_schedules where project_id=p;
    else insert into backup_schedules values(p,u,now()+make_interval(days=>d),d)
      on conflict(project_id) do update set owner_id=u,due=excluded.due,days=d;
    end if;
    return jsonb_build_object('days',d);
 end if;
 if (select count(*) from project_jobs where project_id=p and stage in ('queued','working'))>=8
    then raise exception 'too_large'; end if;
 insert into project_jobs(id,project_id,owner_id,operation,input_revision,options)
 values(k,p,u,a,r,jsonb_build_object('source',ref,'slug',b->>'slug','name',b->>'name'));
 return jsonb_build_object('id',k);
end $$;

create function workspace_run(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
declare response jsonb; prior project_requests; digest bytea:=sha256(convert_to(b::text,'utf8'));
begin
 if k is null then
   if a='backups' then return backup_panel(p,u); end if;
   raise exception 'invalid_request';
 end if;
 select * into prior from project_requests where project_id=p and user_id=u and id=k;
 if found then
   if prior.operation<>a or prior.fingerprint<>digest then raise exception 'batch_conflict'; end if;
   return prior.receipt;
 end if;
 response:=backup_command(p,u,a,k,b);
 insert into project_requests values(p,u,k,a,digest,response);
 insert into audit_entries(project_id,actor,action,resource,result,channel)
 values(p,u::text,a,coalesce(response->>'account',response->>'id',k::text),'ok','workspace');
 return response;
end $$;

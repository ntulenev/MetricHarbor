alter table project_jobs add column started_at timestamptz;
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

-- Match the original project and selected dashboard as well as the package type.
create function replacement_point(src project_jobs) returns uuid language sql stable as $$
 select j.id from project_jobs j where j.project_id=src.project_id and j.id<>src.id
 and j.operation=src.operation and j.stage='complete' and j.verified_at is not null
 and j.expires_at>clock_timestamp() and j.result->>'source'=src.result->>'source'
 and j.options->>'foreign' is not distinct from src.options->>'foreign'
 and j.options->>'dashboard' is not distinct from src.options->>'dashboard'
 and (src.options->>'foreign' is null or j.result->>'source'=src.options->>'foreign')
 order by j.created_at desc limit 1
$$;

delete from backup_operators b where not backup_access(b.project_id,b.user_id,false);
delete from backup_schedules s where not backup_access(s.project_id,s.owner_id,true);

create or replace function backup_command(p uuid,u uuid,a text,k uuid,b jsonb) returns jsonb language plpgsql as $$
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
    if a='cancel' and src.operation='expire' and exists(
       select from project_jobs where id=(src.options->>'source')::uuid and stage='removing')
       then raise exception 'stale_revision'; end if;
    if a='cancel' and src.stage not in ('queued','working') or
       a='retry' and src.stage not in ('failed','cancelled') then raise exception 'stale_revision'; end if;
    if a='retry' and not backup_access(p,u,src.operation='backup' or exists(
        select from project_jobs parent where parent.id=(src.options->>'source')::uuid and parent.operation='backup')) then raise exception 'forbidden'; end if;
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
    if a='expire' and src.verified_at is not null and replacement_point(src) is null
       then raise exception 'dependency'; end if;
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


create or replace function backup_panel(p uuid,u uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('canBackup',backup_access(p,u,true),
 'operators',coalesce((select jsonb_agg(user_id) from backup_operators where project_id=p),'[]'),
 'schedule',(select to_jsonb(s) from backup_schedules s where s.project_id=p),
 'latest',(select jsonb_build_object('verified_at',verified_at,'result',result,'expires_at',expires_at)
     from project_jobs where project_id=p and operation='backup' and options->>'foreign' is null
     and stage='complete' and verified_at is not null and expires_at>now() order by created_at desc limit 1),
 'restored',(select max(updated_at) from project_jobs where project_id=p and operation='recover' and stage='complete'),
 'jobs',coalesce((select jsonb_agg(item) from (
 select to_jsonb(j)-'options'-'lease'-'deadline' ||jsonb_build_object('eligible',j.expires_at>now()) as item from project_jobs j where j.project_id=p
      and j.operation in ('backup','configuration','verify','recover','expire')
 order by created_at desc limit 100) q),'[]'))
$$;


create or replace function migration_panel(p uuid,u uuid) returns jsonb language sql stable as $$
 select jsonb_build_object(
 'templates',coalesce((select jsonb_agg(to_jsonb(t)-'owner_id') from delivery_templates t
    where project_id=p and owner_id=u),'[]'),
 'jobs',coalesce((select jsonb_agg(items) from (select id,operation,stage,options,result,progress,updated_at
    from project_jobs where project_id=p and owner_id=u and operation in ('migration','file')
    order by updated_at desc limit 50) items),'[]'),
 'verified',(select id from project_jobs where project_id=p and operation='backup' and stage='complete'
    and options->>'foreign' is null and verified_at is not null and expires_at>now() order by created_at desc limit 1),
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

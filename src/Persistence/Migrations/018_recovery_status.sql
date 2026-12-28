-- Retain historical success without treating unavailable media as eligible.
alter table project_jobs add column last_verified_at timestamptz;
alter table project_jobs add column verification_failed_at timestamptz;
update project_jobs set last_verified_at=verified_at where verified_at is not null;
with failures as (
 select project_id,options->>'source' as source,max(updated_at) as failed
 from project_jobs where operation='verify' and stage='failed' group by 1,2
)
update project_jobs j set verified_at=null,verification_failed_at=f.failed
 from failures f where j.project_id=f.project_id and j.id::text=f.source
 and j.operation in ('backup','configuration') and (j.verified_at is null or j.verified_at<=f.failed);

-- Repair unsafe legacy schedules explicitly and leave a record for the owner.
insert into audit_entries(project_id,actor,action,resource,result,channel)
 select project_id,owner_id::text,'schedule.shortened',days::text,'ok','migration'
 from backup_schedules where days>7;
update backup_schedules set days=7,due=least(due,now()) where days>7;
alter table backup_schedules add constraint safe_backup_interval check(days between 1 and 7);

create index project_job_history on project_jobs(project_id,created_at desc,id);
create index verified_packages on project_jobs(project_id,created_at desc)
 where operation='backup' and stage='complete' and verified_at is not null;

create function backup_page(p uuid,u uuid,skip_count int) returns jsonb language sql stable as $$
 with history as (
   select id from project_jobs where project_id=p
    and operation in ('backup','configuration','verify','recover','expire')
   order by created_at desc,id limit 51 offset skip_count
 ), pinned as (
   select id from project_jobs where project_id=p and stage in ('queued','working')
    and operation in ('backup','configuration','verify','recover','expire')
   union
   (select id from project_jobs where project_id=p and operation='backup' and options->>'foreign' is null
    and stage='complete' and verified_at is not null and expires_at>now() order by created_at desc,id limit 1)
 ), visible as (
   (select id from history limit 50) union select id from pinned
 )
 select jsonb_build_object('canBackup',backup_access(p,u,true),
 'operators',coalesce((select jsonb_agg(user_id) from backup_operators where project_id=p),'[]'),
 'schedule',(select to_jsonb(s) from backup_schedules s where s.project_id=p),
 'latest',(select jsonb_build_object('verified_at',verified_at,'result',result,'expires_at',expires_at)
     from project_jobs where project_id=p and operation='backup' and options->>'foreign' is null
     and stage='complete' and verified_at is not null and expires_at>now() order by created_at desc limit 1),
 'restored',(select max(updated_at) from project_jobs where project_id=p and operation='recover' and stage='complete'),
 'more',(select count(*)>50 from history),
 'jobs',coalesce((select jsonb_agg(to_jsonb(j)-'options'-'lease'-'deadline' ||
    jsonb_build_object('eligible',j.expires_at>now()) order by j.created_at desc,j.id)
   from visible join project_jobs j using(id)),'[]'))
$$;
create or replace function backup_panel(p uuid,u uuid) returns jsonb language sql stable as $$
 select backup_page(p,u,0)
$$;
